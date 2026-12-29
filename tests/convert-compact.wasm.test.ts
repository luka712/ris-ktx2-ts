import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {beforeAll, describe, expect, it} from "vitest";
import {
    Ktx2Factory,
    KtxErrorCode,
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

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function loadLibKtx(): Promise<any> {
    // @ts-ignore plain ES module glue
    const {default: createRisKtx2Module} = await import("../ris_ktx2.mjs");
    return createRisKtx2Module({instantiateWasm: instantiateWasmFrom(readFileSync(resolve(root, "ris_ktx2.wasm")))});
}

function fillRgba(width: number, height: number, rgba: [number, number, number, number]): Uint8Array {
    const pixels = new Uint8Array(width * height * 4);
    for (let i = 0; i < pixels.length; i += 4) {
        pixels.set(rgba, i);
    }
    return pixels;
}

function writeToBytes(texture: Ktx2Texture): Uint8Array {
    const bytes = (texture.writeToMemory() as Uint8Array).slice();
    texture.delete();
    return bytes;
}

describe("convertCompact with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = await loadLibKtx();
    });

    it("converts a 2D RGBA8 texture to R4G4B4A4", () => {
        const texture = factory.create({baseWidth: 2, baseHeight: 2, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, new Uint8Array([
            0x12, 0x34, 0x56, 0x78,
            0xff, 0x00, 0x80, 0x0f,
            0x1f, 0x2e, 0x3d, 0x4c,
            0x00, 0x00, 0x00, 0x00,
        ]))).toBe(KtxErrorCode.Success);

        expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.Success);
        expect(texture.vkFormat).toBe(VkFormat.R4G4B4A4_UNORM_PACK16);
        expect(texture.typeSize).toBe(2);
        expect(texture.dataSize).toBe(2 * 2 * 2);
        expect(texture.getRowPitch(0)).toBe(4);
        expect(Array.from(texture.getImage(0, 0, 0))).toEqual([
            0x57, 0x13,
            0x80, 0xf0,
            0x34, 0x12,
            0x00, 0x00,
        ]);

        const loaded = factory.createFromBuffer(writeToBytes(texture));
        expect(loaded.vkFormat).toBe(VkFormat.R4G4B4A4_UNORM_PACK16);
        expect(loaded.typeSize).toBe(2);
        expect(loaded.dataSize).toBe(8);
        expect(Array.from(loaded.getImage(0, 0, 0))).toEqual([
            0x57, 0x13,
            0x80, 0xf0,
            0x34, 0x12,
            0x00, 0x00,
        ]);
        loaded.delete();
    });

    it.each([
        [VkFormat.R5G6B5_UNORM_PACK16, [0xaa, 0x11, 0x10, 0xf8, 0x67, 0x19, 0x00, 0x00]],
        [VkFormat.R5G5B5A1_UNORM_PACK16, [0x94, 0x11, 0x21, 0xf8, 0x4e, 0x19, 0x00, 0x00]],
    ] as const)("converts a 2D RGBA8 texture to VkFormat %s", (vkFormat, expected) => {
        const texture = factory.create({baseWidth: 2, baseHeight: 2, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, new Uint8Array([
            0x12, 0x34, 0x56, 0x78,
            0xff, 0x00, 0x80, 0xff,
            0x1f, 0x2e, 0x3d, 0x4c,
            0x00, 0x00, 0x00, 0x00,
        ]))).toBe(KtxErrorCode.Success);

        expect(texture.convertCompact({vkFormat})).toBe(KtxErrorCode.Success);
        expect(texture.vkFormat).toBe(vkFormat);
        expect(texture.typeSize).toBe(2);
        expect(texture.dataSize).toBe(8);
        expect(texture.getRowPitch(0)).toBe(4);
        expect(Array.from(texture.getImage(0, 0, 0))).toEqual(expected);

        const loaded = factory.createFromBuffer(writeToBytes(texture));
        expect(loaded.vkFormat).toBe(vkFormat);
        expect(Array.from(loaded.getImage(0, 0, 0))).toEqual(expected);
        loaded.delete();
    });

    it("converts every mip level", () => {
        const texture = factory.create({
            baseWidth: 4, baseHeight: 4, numLevels: 2, vkFormat: VkFormat.R8G8B8A8_UNORM,
        });
        texture.setImageFromMemory(0, 0, 0, fillRgba(4, 4, [0xf0, 0x00, 0x00, 0xff]));
        texture.setImageFromMemory(1, 0, 0, fillRgba(2, 2, [0x00, 0xf0, 0x00, 0xff]));

        expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.Success);
        expect(texture.numLevels).toBe(2);
        expect(texture.dataSize).toBe(4 * 4 * 2 + 2 * 2 * 2);
        expect(Array.from(texture.getImage(0, 0, 0).subarray(0, 2))).toEqual([0x0f, 0xf0]);
        expect(Array.from(texture.getImage(1, 0, 0).subarray(0, 2))).toEqual([0x0f, 0x0f]);
        texture.delete();
    });

    it("converts every layer of a 2D array", () => {
        const texture = factory.create({
            baseWidth: 2, baseHeight: 2, numLayers: 2, isArray: true, vkFormat: VkFormat.R8G8B8A8_UNORM,
        });
        texture.setImageFromMemory(0, 0, 0, fillRgba(2, 2, [0xf0, 0x00, 0x00, 0xff]));
        texture.setImageFromMemory(0, 1, 0, fillRgba(2, 2, [0x00, 0x00, 0xf0, 0xff]));

        expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.Success);
        expect(texture.isArray).toBe(true);
        expect(texture.numLayers).toBe(2);
        expect(Array.from(texture.getImage(0, 0, 0).subarray(0, 2))).toEqual([0x0f, 0xf0]);
        expect(Array.from(texture.getImage(0, 1, 0).subarray(0, 2))).toEqual([0xff, 0x00]);
        texture.delete();
    });

    it("converts every cubemap face", () => {
        const texture = factory.create({
            baseWidth: 2, baseHeight: 2, numFaces: 6, isCubemap: true, vkFormat: VkFormat.R8G8B8A8_UNORM,
        });
        for (let face = 0; face < 6; face++) {
            texture.setImageFromMemory(0, 0, face, fillRgba(2, 2, [0, face << 4, 0, 0xff]));
        }

        expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.Success);
        expect(texture.isCubemap).toBe(true);
        expect(texture.numFaces).toBe(6);
        for (let face = 0; face < 6; face++) {
            expect(Array.from(texture.getImage(0, 0, face).subarray(0, 2))).toEqual([0x0f, face]);
        }
        texture.delete();
    });

    it("keeps key/value metadata", () => {
        const texture = factory.create({baseWidth: 2, baseHeight: 2, vkFormat: VkFormat.R8G8B8A8_UNORM});
        texture.setImageFromMemory(0, 0, 0, fillRgba(2, 2, [0xff, 0xff, 0xff, 0xff]));
        texture.addKVPairString("KTXorientation", "rd");

        expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.Success);
        expect(texture.findKeyValue("KTXorientation")).toBe("rd");
        texture.delete();
    });

    it("returns InvalidOperation when converting an already compact texture", () => {
        const texture = factory.create({baseWidth: 2, baseHeight: 2, vkFormat: VkFormat.R8G8B8A8_UNORM});
        texture.setImageFromMemory(0, 0, 0, fillRgba(2, 2, [0xff, 0xff, 0xff, 0xff]));
        expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.Success);
        expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.InvalidOperation);
        texture.delete();
    });
});
