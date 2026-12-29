import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {beforeAll, describe, expect, it} from "vitest";
import {
    KtxAstcQualityLevel,
    Ktx2Factory,
    KtxAstcBlockDimension,
    KtxErrorCode,
    KtxSupercompressionScheme,
    KtxDFTransfer,
    VkFormat,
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

describe("compressAstc with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = await loadLibKtx();
    });

    const cases: Array<[KtxAstcBlockDimension, number, number, VkFormat]> = [
        [KtxAstcBlockDimension.D4x4, 4, 4, VkFormat.ASTC_4X4_SRGB_BLOCK],
        [KtxAstcBlockDimension.D6x6, 6, 6, VkFormat.ASTC_6X6_SRGB_BLOCK],
    ];

    it.each(cases)("encodes 64x64 RGBA8 as ASTC block dimension %s", (dimension, bw, bh, expectedFormat) => {
        const texture = factory.create({baseWidth: 64, baseHeight: 64});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(64, 64))).toBe(KtxErrorCode.Success);

        const code = texture.compressAstc({blockDimension: dimension, qualityLevel: KtxAstcQualityLevel.Fastest});

        expect(code).toBe(KtxErrorCode.Success);
        expect(texture.vkFormat).toBe(expectedFormat);
        expect(texture.baseWidth).toBe(64);
        expect(texture.baseHeight).toBe(64);
        expect(texture.baseDepth).toBe(0);
        expect(texture.typeSize).toBe(1);
        expect(texture.needsTranscoding).toBe(false);
        expect(texture.dataSize).toBe(Math.ceil(64 / bw) * Math.ceil(64 / bh) * 16);

        const bytes = (texture.writeToMemory() as Uint8Array).slice();
        texture.delete();

        const loaded = factory.createFromBuffer(bytes);
        expect(loaded.vkFormat).toBe(expectedFormat);
        expect(loaded.dataSize).toBe(Math.ceil(64 / bw) * Math.ceil(64 / bh) * 16);
        expect(loaded.baseWidth).toBe(64);
        expect(loaded.baseHeight).toBe(64);
        expect(loaded.baseDepth).toBe(0);
        expect(loaded.typeSize).toBe(1);
        loaded.delete();
    });

    it("encodes with the defaults", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 16, vkFormat: VkFormat.R8G8B8A8_UNORM});
        texture.setImageFromMemory(0, 0, 0, gradient(16, 16));
        expect(texture.compressAstc()).toBe(KtxErrorCode.Success);
        expect(texture.vkFormat).toBe(VkFormat.ASTC_4X4_UNORM_BLOCK);
        texture.delete();
    });

    it("returns InvalidOperation when the texture is already ASTC", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 16});
        texture.setImageFromMemory(0, 0, 0, gradient(16, 16));
        texture.compressAstc({qualityLevel: KtxAstcQualityLevel.Fastest});
        expect(texture.compressAstc()).toBe(KtxErrorCode.InvalidOperation);
        texture.delete();
    });

    it("decodeAstc turns ASTC back into RGBA8", () => {
        const texture = factory.create({baseWidth: 16, baseHeight: 16});
        texture.setImageFromMemory(0, 0, 0, gradient(16, 16));
        texture.compressAstc({qualityLevel: KtxAstcQualityLevel.Fastest});
        const code = texture.decodeAstc();
        expect(code).toBe(KtxErrorCode.Success);
        expect([VkFormat.R8G8B8A8_SRGB, VkFormat.R8G8B8A8_UNORM]).toContain(texture.vkFormat);
        expect(texture.dataSize).toBe(16 * 16 * 4);
        texture.delete();
    });
});

describe("supercompressionScheme with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = await loadLibKtx();
    });

    function filled() {
        const texture = factory.create({baseWidth: 16, baseHeight: 16});
        texture.setImageFromMemory(0, 0, 0, gradient(16, 16));
        return texture;
    }

    it("is NONE for a new texture", () => {
        expect(filled().supercompressionScheme).toBe(KtxSupercompressionScheme.None);
    });

    it("tracks deflate and basis compression and survives a write/read round trip", () => {
        const cases: Array<[(t: ReturnType<typeof filled>) => KtxErrorCode, KtxSupercompressionScheme]> = [
            [t => t.deflateZstd(5), KtxSupercompressionScheme.Zstd],
            [t => t.deflateZlib(5), KtxSupercompressionScheme.Zlib],
            [t => t.compressBasis({}), KtxSupercompressionScheme.BasisLz],
            [t => t.compressBasis({uastc: true}), KtxSupercompressionScheme.None],
        ];
        for (const [run, expected] of cases) {
            const texture = filled();
            expect(run(texture)).toBe(KtxErrorCode.Success);
            expect(texture.supercompressionScheme).toBe(expected);
            expect(texture.createCopy().supercompressionScheme).toBe(expected);
            const bytes = texture.writeToMemory();
            expect(factory.createFromBuffer(bytes).supercompressionScheme).toBe(expected);
        }
    });
});

describe("oetf with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = await loadLibKtx();
    });

    it.each([
        [VkFormat.R8G8B8A8_SRGB, KtxDFTransfer.SRGB],
        [VkFormat.R8G8B8A8_UNORM, KtxDFTransfer.LINEAR],
    ])("reads the transfer function for vkFormat %s", (vkFormat, expected) => {
        const texture = factory.create({baseWidth: 16, baseHeight: 16, vkFormat});
        expect(texture.oetf).toBe(expected);
        expect(texture.createCopy().oetf).toBe(expected);
        texture.setImageFromMemory(0, 0, 0, gradient(16, 16));
        expect(factory.createFromBuffer(texture.writeToMemory()).oetf).toBe(expected);
    });
});
