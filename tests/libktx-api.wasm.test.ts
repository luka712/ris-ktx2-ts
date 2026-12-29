import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {beforeAll, describe, expect, it} from "vitest";
import {
    Ktx2Factory,
    KtxAstcBlockDimension,
    KtxAstcQualityLevel,
    KtxDFModel,
    KtxDFPrimaries,
    KtxErrorCode,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
    KtxSupercompressionScheme,
    KtxUastcFlags,
    VkFormat,
    type Ktx2Texture,
} from "../src";

/** Emscripten 7.0.5 ignores Module.wasmBinary, so pass the bytes through instantiateWasm. */
function instantiateWasmFrom(bytes: Uint8Array) {
    return (imports: WebAssembly.Imports, successCallback: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void) => {
        WebAssembly.instantiate(bytes as BufferSource, imports).then((output) => successCallback(output.instance, output.module));
        return {};
    };
}

// Real ris_ktx2 wasm, loaded in Node for tests only. The package itself never
// imports node:fs; this file is not part of dist.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function loadLibKtx(): Promise<any> {
    // @ts-ignore plain ES module glue
    const {default: createRisKtx2Module} = await import("../ris_ktx2.mjs");
    return createRisKtx2Module({instantiateWasm: instantiateWasmFrom(readFileSync(resolve(root, "ris_ktx2.wasm")))});
}

function gradient(width: number, height: number): Uint8Array {
    const pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            pixels.set([x * 4, y * 4, (x ^ y) * 4, 255], i);
        }
    }
    return pixels;
}


/** ris_ktx2's own image offset, to check the TypeScript level-index math against. */
function nativeOffset(texture: Ktx2Texture, level: number, layer: number, faceSlice: number): number {
    return (texture as unknown as {ktxTexture: any}).ktxTexture.getImageOffset(level, layer, faceSlice).offset;
}

function writeToBytes(texture: Ktx2Texture): Uint8Array {
    const bytes = (texture.writeToMemory() as Uint8Array).slice();
    texture.delete();
    return bytes;
}

describe("libktx-shaped accessors with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = await loadLibKtx();
    });

    it("getImageOffset matches the ris_ktx2 image offsets for an array texture", () => {
        const texture = factory.create({
            baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM,
            numLevels: 3, numLayers: 3, isArray: true,
        });
        for (let level = 0; level < 3; level++) {
            for (let layer = 0; layer < 3; layer++) {
                expect(texture.setImageFromMemory(level, layer, 0, gradient(16 >> level, 16 >> level))).toBe(KtxErrorCode.Success);
            }
        }
        const loaded = factory.createFromBuffer(writeToBytes(texture));
        for (let level = 0; level < 3; level++) {
            for (let layer = 0; layer < 3; layer++) {
                expect(loaded.getImageOffset(level, layer, 0)).toBe(nativeOffset(loaded, level, layer, 0));
            }
        }
        loaded.delete();
    });

    it("getImageOffset matches ris_ktx2 for cubemap faces", () => {
        const texture = factory.create({
            baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM,
            numLevels: 2, numFaces: 6, isCubemap: true,
        });
        for (let level = 0; level < 2; level++) {
            for (let face = 0; face < 6; face++) {
                expect(texture.setImageFromMemory(level, 0, face, gradient(8 >> level, 8 >> level))).toBe(KtxErrorCode.Success);
            }
        }
        const loaded = factory.createFromBuffer(writeToBytes(texture));
        for (let level = 0; level < 2; level++) {
            for (let face = 0; face < 6; face++) {
                expect(loaded.getImageOffset(level, 0, face)).toBe(nativeOffset(loaded, level, 0, face));
            }
        }
        loaded.delete();
    });

    it("levelIndex and dfd agree with the file libktx wrote", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_SRGB, numLevels: 2});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 8))).toBe(KtxErrorCode.Success);
        expect(texture.setImageFromMemory(1, 0, 0, gradient(8, 4))).toBe(KtxErrorCode.Success);
        const bytes = writeToBytes(texture);
        const view = new DataView(bytes.buffer, bytes.byteOffset);
        const loaded = factory.createFromBuffer(bytes);

        expect(loaded.levelIndex).toHaveLength(2);
        expect(loaded.levelIndex[0].uncompressedByteLength).toBe(16n * 8n * 4n);
        const level1 = Number(loaded.levelIndex[1].byteOffset);
        expect(bytes.subarray(level1, level1 + 4)).toEqual(gradient(8, 4).subarray(0, 4));

        // DFD byteOffset and byteLength are at 48 and 52 in the header.
        const dfdOffset = view.getUint32(48, true);
        const dfdLength = view.getUint32(52, true);
        expect(loaded.dfd[0]).toBe(dfdLength);
        expect(loaded.dfd.length * 4).toBe(dfdLength);
        expect(loaded.dfd[1]).toBe(view.getUint32(dfdOffset + 4, true));
        expect(loaded.supercompressionGlobalData).toHaveLength(0);
        loaded.delete();
    });

    it("copies the BasisLZ global data of an ETC1S texture", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 16))).toBe(KtxErrorCode.Success);
        expect(texture.compressBasis({uastc: false})).toBe(KtxErrorCode.Success);
        const bytes = writeToBytes(texture);
        const view = new DataView(bytes.buffer, bytes.byteOffset);
        const loaded = factory.createFromBuffer(bytes);

        // Supercompression scheme is at 44; sgdByteOffset and sgdByteLength are 64-bit at 64 and 72.
        expect(view.getUint32(44, true)).toBe(1);
        expect(loaded.supercompressionScheme).toBe(KtxSupercompressionScheme.BasisLz);
        const offset = Number(view.getBigUint64(64, true));
        const length = Number(view.getBigUint64(72, true));
        expect(length).toBeGreaterThan(0);
        expect(loaded.supercompressionGlobalData).toEqual(bytes.slice(offset, offset + length));
        expect(() => loaded.getImageOffset(0, 0, 0)).toThrow(/supercompressed/);
        loaded.delete();
    });

    it("findKeyValueBytes returns raw bytes, sees later edits, and outlives the texture", () => {
        const texture = factory.create({baseWidth: 4, baseHeight: 4, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(4, 4))).toBe(KtxErrorCode.Success);
        const loaded = factory.createFromBuffer(writeToBytes(texture));

        const writer = loaded.findKeyValueBytes("KTXwriter")!;
        expect(writer[writer.length - 1]).toBe(0);
        expect(new TextDecoder().decode(writer.subarray(0, -1))).toBe(loaded.findKeyValue("KTXwriter"));

        expect(loaded.addKVPairByte("custom", new Uint8Array([1, 0, 255]))).toBe(KtxErrorCode.Success);
        const custom = loaded.findKeyValueBytes("custom")!;
        expect(Array.from(custom)).toEqual([1, 0, 255]);
        expect(loaded.kvData.custom).toBeDefined();

        loaded.delete();
        expect(Array.from(custom)).toEqual([1, 0, 255]);
    });

    it("compressBasis and compressAstc succeed with threadCount >= 2 on the single-threaded build", () => {
        const pixels = gradient(16, 16);

        const etc1s = factory.create({baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(etc1s.setImageFromMemory(0, 0, 0, pixels)).toBe(KtxErrorCode.Success);
        expect(etc1s.compressBasis({uastc: false, threadCount: 8})).toBe(KtxErrorCode.Success);
        etc1s.delete();

        const uastc = factory.create({baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(uastc.setImageFromMemory(0, 0, 0, pixels)).toBe(KtxErrorCode.Success);
        expect(uastc.compressBasis({uastc: true, threadCount: 8})).toBe(KtxErrorCode.Success);
        uastc.delete();

        const astc = factory.create({baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(astc.setImageFromMemory(0, 0, 0, pixels)).toBe(KtxErrorCode.Success);
        expect(astc.compressAstc({
            blockDimension: KtxAstcBlockDimension.D4x4,
            qualityLevel: KtxAstcQualityLevel.Fastest,
            threadCount: 8,
        })).toBe(KtxErrorCode.Success);
        astc.delete();
    });

    it("creates 1D, 3D, and non-RGBA8 textures via factory.create", () => {
        const tex1d = factory.create({baseWidth: 8, baseHeight: 1, numDimensions: 1, vkFormat: VkFormat.R8_UNORM});
        expect(tex1d.numDimensions).toBe(1);
        expect(tex1d.baseWidth).toBe(8);
        expect(tex1d.baseHeight).toBe(1);
        expect(tex1d.baseDepth).toBe(0);
        expect(tex1d.vkFormat).toBe(VkFormat.R8_UNORM);
        expect(tex1d.numComponents).toBe(1);
        expect(tex1d.getRowPitch(0)).toBe(8);
        expect(tex1d.getImageSize(0)).toBe(8);
        expect(tex1d.setImageFromMemory(0, 0, 0, new Uint8Array(8).fill(42))).toBe(KtxErrorCode.Success);
        const loaded1d = factory.createFromBuffer(writeToBytes(tex1d));
        expect(loaded1d.numDimensions).toBe(1);
        expect(loaded1d.vkFormat).toBe(VkFormat.R8_UNORM);
        expect(loaded1d.getImage(0, 0, 0)[0]).toBe(42);
        loaded1d.delete();

        const tex3d = factory.create({baseWidth: 4, baseHeight: 4, baseDepth: 2, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(tex3d.numDimensions).toBe(3);
        expect(tex3d.baseDepth).toBe(2);
        expect(tex3d.getRowPitch(0)).toBe(16);
        expect(tex3d.getImageSize(0)).toBe(64);
        expect(tex3d.setImageFromMemory(0, 0, 0, new Uint8Array(64).fill(11))).toBe(KtxErrorCode.Success);
        expect(tex3d.setImageFromMemory(0, 0, 1, new Uint8Array(64).fill(22))).toBe(KtxErrorCode.Success);
        const loaded3d = factory.createFromBuffer(writeToBytes(tex3d));
        expect(loaded3d.numDimensions).toBe(3);
        expect(loaded3d.baseDepth).toBe(2);
        expect(loaded3d.getImage(0, 0, 0)[0]).toBe(11);
        expect(loaded3d.getImage(0, 0, 1)[0]).toBe(22);
        loaded3d.delete();

        const texFloat = factory.create({baseWidth: 4, baseHeight: 4, vkFormat: VkFormat.R16G16B16A16_SFLOAT});
        expect(texFloat.vkFormat).toBe(VkFormat.R16G16B16A16_SFLOAT);
        expect(texFloat.numComponents).toBe(4);
        expect(texFloat.getRowPitch(0)).toBe(32);
        expect(texFloat.getImageSize(0)).toBe(128);
        texFloat.delete();
    });

    it("exposes isCompressed, numDimensions, colorModel, primaries, premultipliedAlpha, numComponents, getRowPitch, getImageSize", () => {
        const tex = factory.create({baseWidth: 8, baseHeight: 4, numLevels: 2, vkFormat: VkFormat.R8G8B8A8_SRGB});
        expect(tex.isCompressed).toBe(false);
        expect(tex.numDimensions).toBe(2);
        expect(tex.colorModel).toBe(KtxDFModel.RGBSDA);
        expect(tex.primaries).toBe(KtxDFPrimaries.BT709);
        expect(tex.premultipliedAlpha).toBe(false);
        expect(tex.numComponents).toBe(4);
        expect(tex.getRowPitch(0)).toBe(32);
        expect(tex.getRowPitch(1)).toBe(16);
        expect(tex.getImageSize(0)).toBe(128);
        expect(tex.getImageSize(1)).toBe(32);

        expect(tex.setImageFromMemory(0, 0, 0, gradient(8, 4))).toBe(KtxErrorCode.Success);
        expect(tex.setImageFromMemory(1, 0, 0, gradient(4, 2))).toBe(KtxErrorCode.Success);
        expect(tex.compressAstc({})).toBe(KtxErrorCode.Success);
        expect(tex.isCompressed).toBe(true);
        expect(tex.colorModel).toBe(KtxDFModel.ASTC);
        tex.delete();
    });
});
