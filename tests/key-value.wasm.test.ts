import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {beforeAll, describe, expect, it} from "vitest";
import {Ktx2Factory, KtxErrorCode, VkFormat} from "../src";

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

describe("key-value metadata with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = await loadLibKtx();
    });

    it("adds, finds, deletes, and round-trips string and byte pairs", () => {
        const texture = factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(8, 8))).toBe(KtxErrorCode.Success);

        // Use a custom key for the string value: libktx writes KTXwriter itself
        // when saving, so a deleted KTXwriter would reappear after writeToMemory.
        expect(texture.addKVPairString("MyApp.author", "ris-ktx2-ts")).toBe(KtxErrorCode.Success);
        expect(texture.findKeyValue("MyApp.author")).toBe("ris-ktx2-ts");

        const bytes = new Uint8Array([1, 2, 3, 4]);
        expect(texture.addKVPairByte("MyApp.customData", bytes)).toBe(KtxErrorCode.Success);
        expect(texture.findKeyValue("MyApp.customData")).toBeDefined();

        texture.deleteKVPair("MyApp.author");
        expect(texture.findKeyValue("MyApp.author")).toBeUndefined();
        expect(texture.findKeyValue("MyApp.customData")).toBeDefined();

        const ktx2Bytes = (texture.writeToMemory() as Uint8Array).slice();
        texture.delete();

        const loaded = factory.createFromBuffer(ktx2Bytes);
        expect(loaded.findKeyValue("MyApp.customData")).toBeDefined();
        expect(loaded.findKeyValue("MyApp.author")).toBeUndefined();
        loaded.delete();
    });

    it("returns InvalidValue when the key is empty", () => {
        const texture = factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.addKVPairString("", "x")).toBe(KtxErrorCode.InvalidValue);
        texture.delete();
    });

    it("round-trips KTXwriter and KTXorientation through kvData", () => {
        const texture = factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(8, 8))).toBe(KtxErrorCode.Success);
        expect(texture.kvData).toEqual({});

        expect(texture.addKVPairString("KTXwriter", "ris-ktx2-ts")).toBe(KtxErrorCode.Success);
        expect(texture.addKVPairString("KTXorientation", "rd")).toBe(KtxErrorCode.Success);
        // kvData updates live as keys are added and deleted.
        expect(texture.kvData).toEqual({
            KTXwriter: "ris-ktx2-ts",
            KTXorientation: "rd",
        });

        expect(texture.addKVPairByte("MyApp.bin", new TextEncoder().encode("hello\0"))).toBe(KtxErrorCode.Success);
        expect(texture.kvData["MyApp.bin"]).toBe("hello");

        texture.deleteKVPair("MyApp.bin");
        expect(texture.kvData["MyApp.bin"]).toBeUndefined();

        const bytes = (texture.writeToMemory() as Uint8Array).slice();
        texture.delete();

        const loaded = factory.createFromBuffer(bytes);
        expect(loaded.kvData.KTXorientation).toBe("rd");
        expect(loaded.kvData.KTXwriter).toContain("ris-ktx2-ts");
        loaded.delete();
    });
});
