import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {beforeAll, describe, expect, it} from "vitest";
import {
    Ktx2Factory,
    KtxErrorCode,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
    KtxSupercompressionScheme,
    KtxUastcFlags,
    VkFormat,
    type IKtx2Texture,
} from "../src";

// Real libktx wasm, loaded in Node for tests only. The package itself never
// imports node:fs; this file is not part of dist.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function loadLibKtx(): Promise<any> {
    const glue = readFileSync(resolve(root, "libktx.js"), "utf8");
    const LIBKTX = new Function("require", "__dirname", "__filename", glue + "\nreturn LIBKTX;")(
        createRequire(import.meta.url), root, resolve(root, "libktx.js"),
    );
    return LIBKTX({wasmBinary: readFileSync(resolve(root, "libktx.wasm"))});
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


function writeToBytes(texture: IKtx2Texture): Uint8Array {
    const bytes = (texture.writeToMemory() as Uint8Array).slice();
    texture.delete();
    return bytes;
}

describe("libktx-shaped accessors with the real libktx wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {_ktxLib?: unknown})._ktxLib = await loadLibKtx();
    });

    it("getImageOffset matches the getImage offsets libktx uses for an array texture", () => {
        const texture = factory.create({
            baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM,
            numLevels: 3, numLayers: 3, isArray: true,
        });
        for (let level = 0; level < 3; level++) {
            for (let layer = 0; layer < 3; layer++) {
                expect(texture.setImageFromMemory(level, layer, 0, gradient(16 >> level, 16 >> level))).toBe(KtxErrorCode.SUCCESS);
            }
        }
        const loaded = factory.createFromBuffer(writeToBytes(texture));
        const base = loaded.getImage(2, 0, 0).byteOffset;
        for (let level = 0; level < 3; level++) {
            for (let layer = 0; layer < 3; layer++) {
                expect(loaded.getImageOffset(level, layer, 0)).toBe(loaded.getImage(level, layer, 0).byteOffset - base);
            }
        }
        loaded.delete();
    });

    it("getImageOffset matches getImage for cubemap faces", () => {
        const texture = factory.create({
            baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM,
            numLevels: 2, numFaces: 6, isCubemap: true,
        });
        for (let level = 0; level < 2; level++) {
            for (let face = 0; face < 6; face++) {
                expect(texture.setImageFromMemory(level, 0, face, gradient(8 >> level, 8 >> level))).toBe(KtxErrorCode.SUCCESS);
            }
        }
        const loaded = factory.createFromBuffer(writeToBytes(texture));
        const base = loaded.getImage(1, 0, 0).byteOffset;
        for (let level = 0; level < 2; level++) {
            for (let face = 0; face < 6; face++) {
                expect(loaded.getImageOffset(level, 0, face)).toBe(loaded.getImage(level, 0, face).byteOffset - base);
            }
        }
        loaded.delete();
    });

    it("levelIndex and dfd agree with the file libktx wrote", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_SRGB, numLevels: 2});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 8))).toBe(KtxErrorCode.SUCCESS);
        expect(texture.setImageFromMemory(1, 0, 0, gradient(8, 4))).toBe(KtxErrorCode.SUCCESS);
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
        expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 16))).toBe(KtxErrorCode.SUCCESS);
        expect(texture.compressBasis({uastc: false})).toBe(KtxErrorCode.SUCCESS);
        const bytes = writeToBytes(texture);
        const view = new DataView(bytes.buffer, bytes.byteOffset);
        const loaded = factory.createFromBuffer(bytes);

        // Supercompression scheme is at 44; sgdByteOffset and sgdByteLength are 64-bit at 64 and 72.
        expect(view.getUint32(44, true)).toBe(1);
        expect(loaded.supercompressionScheme).toBe(KtxSupercompressionScheme.BASIS_LZ);
        const offset = Number(view.getBigUint64(64, true));
        const length = Number(view.getBigUint64(72, true));
        expect(length).toBeGreaterThan(0);
        expect(loaded.supercompressionGlobalData).toEqual(bytes.slice(offset, offset + length));
        expect(() => loaded.getImageOffset(0, 0, 0)).toThrow(/supercompressed/);
        loaded.delete();
    });

    it("findKeyValueBytes returns raw bytes, sees later edits, and outlives the texture", () => {
        const texture = factory.create({baseWidth: 4, baseHeight: 4, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(4, 4))).toBe(KtxErrorCode.SUCCESS);
        const loaded = factory.createFromBuffer(writeToBytes(texture));

        const writer = loaded.findKeyValueBytes("KTXwriter")!;
        expect(writer[writer.length - 1]).toBe(0);
        expect(new TextDecoder().decode(writer.subarray(0, -1))).toBe(loaded.findKeyValue("KTXwriter"));

        expect(loaded.addKVPairByte("custom", new Uint8Array([1, 0, 255]))).toBe(KtxErrorCode.SUCCESS);
        const custom = loaded.findKeyValueBytes("custom")!;
        expect(Array.from(custom)).toEqual([1, 0, 255]);
        expect(loaded.kvData.custom).toBeUndefined();

        loaded.delete();
        expect(Array.from(custom)).toEqual([1, 0, 255]);
    });
});
