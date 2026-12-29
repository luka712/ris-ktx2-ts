import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {beforeAll, describe, expect, it} from "vitest";
import {
    Ktx2Factory,
    KtxErrorCode,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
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

function levelImageSum(texture: Ktx2Texture, level: number, layers: number, faces: number): number {
    let sum = 0;
    for (let layer = 0; layer < layers; layer++) {
        for (let face = 0; face < faces; face++) {
            sum += texture.getImage(level, layer, face).byteLength;
        }
    }
    return sum;
}

function writeAndReload(factory: Ktx2Factory, texture: Ktx2Texture): Ktx2Texture {
    const bytes = (texture.writeToMemory() as Uint8Array).slice();
    texture.delete();
    return factory.createFromBuffer(bytes);
}

describe("getLevelSize with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = await loadLibKtx();
    });

    it("is width * height * 4 after a created RGBA8 texture is written and loaded", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 8))).toBe(KtxErrorCode.Success);
        const loaded = writeAndReload(factory, texture);
        expect(loaded.getLevelSize(0)).toBe(16 * 8 * 4);
        expect(levelImageSum(loaded, 0, 1, 1)).toBe(16 * 8 * 4);
        loaded.delete();
    });

    it("is the size of all faces of a cubemap level", () => {
        const texture = factory.create({
            baseWidth: 8,
            baseHeight: 8,
            vkFormat: VkFormat.R8G8B8A8_UNORM,
            numFaces: 6,
            isCubemap: true,
        });
        for (let face = 0; face < 6; face++) {
            expect(texture.setImageFromMemory(0, 0, face, gradient(8, 8))).toBe(KtxErrorCode.Success);
        }
        const loaded = writeAndReload(factory, texture);
        expect(loaded.getLevelSize(0)).toBe(8 * 8 * 4 * 6);
        expect(levelImageSum(loaded, 0, 1, 6)).toBe(8 * 8 * 4 * 6);
        loaded.delete();
    });

    it("returns each mip level size for a multi-level texture", () => {
        const texture = factory.create({
            baseWidth: 16,
            baseHeight: 16,
            vkFormat: VkFormat.R8G8B8A8_UNORM,
            numLevels: 2,
        });
        expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 16))).toBe(KtxErrorCode.Success);
        expect(texture.setImageFromMemory(1, 0, 0, gradient(8, 8))).toBe(KtxErrorCode.Success);
        const loaded = writeAndReload(factory, texture);
        expect(loaded.getLevelSize(0)).toBe(16 * 16 * 4);
        expect(loaded.getLevelSize(1)).toBe(8 * 8 * 4);
        expect(levelImageSum(loaded, 0, 1, 1)).toBe(16 * 16 * 4);
        expect(levelImageSum(loaded, 1, 1, 1)).toBe(8 * 8 * 4);
        loaded.delete();
    });

    it("round-trips through writeToMemory and createFromBuffer", () => {
        const texture = factory.create({
            baseWidth: 16,
            baseHeight: 8,
            vkFormat: VkFormat.R8G8B8A8_UNORM,
            numLayers: 3,
            isArray: true,
        });
        for (let layer = 0; layer < 3; layer++) {
            expect(texture.setImageFromMemory(0, layer, 0, gradient(16, 8))).toBe(KtxErrorCode.Success);
        }
        const expected = 16 * 8 * 4 * 3;
        const loaded = writeAndReload(factory, texture);
        expect(loaded.getLevelSize(0)).toBe(expected);
        expect(levelImageSum(loaded, 0, 3, 1)).toBe(expected);
        loaded.delete();
    });

    it("transcodes to the supported block-compressed targets and the alpha-based selectors", () => {
        const cases: Array<[KtxTranscodeFormat, VkFormat[]]> = [
            [KtxTranscodeFormat.BC4_R, [VkFormat.BC4_UNORM_BLOCK]],
            [KtxTranscodeFormat.BC5_RG, [VkFormat.BC5_UNORM_BLOCK]],
            [KtxTranscodeFormat.ETC2_EAC_R11, [VkFormat.EAC_R11_UNORM_BLOCK]],
            [KtxTranscodeFormat.ETC2_EAC_RG11, [VkFormat.EAC_R11G11_UNORM_BLOCK]],
            [KtxTranscodeFormat.ETC1_RGB, [VkFormat.ETC2_R8G8B8_UNORM_BLOCK]],
            [KtxTranscodeFormat.BC1_RGB, [VkFormat.BC1_RGB_UNORM_BLOCK]],
            [KtxTranscodeFormat.ETC, [VkFormat.ETC2_R8G8B8_UNORM_BLOCK, VkFormat.ETC2_R8G8B8A8_UNORM_BLOCK]],
            [KtxTranscodeFormat.BC1_OR_3, [VkFormat.BC1_RGB_UNORM_BLOCK, VkFormat.BC3_UNORM_BLOCK]],
            [KtxTranscodeFormat.RGB565, [VkFormat.R5G6B5_UNORM_PACK16]],
            [KtxTranscodeFormat.BGR565, [VkFormat.B5G6R5_UNORM_PACK16]],
            [KtxTranscodeFormat.RGBA4444, [VkFormat.R4G4B4A4_UNORM_PACK16]],
        ];
        for (const [target, expected] of cases) {
            const texture = factory.create({baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM});
            expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 16))).toBe(KtxErrorCode.Success);
            expect(texture.compressBasis({uastc: true, uastcFlags: KtxUastcFlags.LevelFastest})).toBe(KtxErrorCode.Success);
            const loaded = writeAndReload(factory, texture);
            expect(loaded.transcodeBasis(target, KtxTranscodeFlags.None)).toBe(KtxErrorCode.Success);
            expect(expected).toContain(loaded.vkFormat);
            expect(loaded.getImage(0, 0, 0).byteLength).toBe(loaded.getImageSize(0));
            loaded.delete();
        }
    });

    it("keeps the load-time index size after Basis transcode, which is not the in-memory getImage size", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(16, 16))).toBe(KtxErrorCode.Success);
        expect(texture.compressBasis({uastc: true, uastcFlags: KtxUastcFlags.LevelFastest})).toBe(KtxErrorCode.Success);

        const loaded = writeAndReload(factory, texture);
        const indexSize = loaded.getLevelSize(0);
        expect(indexSize).toBe(loaded.dataSize);

        expect(loaded.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None)).toBe(KtxErrorCode.Success);
        const imageSize = loaded.getImage(0, 0, 0).byteLength;
        expect(imageSize).toBe(16 * 16 * 4);
        // getLevelSize is the KTX2 level index at load time. libktx
        // ktxTexture_GetLevelSize would be imageSize (the transcoded data).
        expect(loaded.getLevelSize(0)).toBe(indexSize);
        expect(loaded.getLevelSize(0)).not.toBe(imageSize);
        loaded.delete();
    });
});
