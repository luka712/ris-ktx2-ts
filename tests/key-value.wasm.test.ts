import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {beforeAll, describe, expect, it} from "vitest";
import {Ktx2Factory, KtxErrorCode, VkFormat} from "../src";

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

describe("key-value metadata with the real libktx wasm", () => {
    const factory = new Ktx2Factory();

    beforeAll(async () => {
        (Ktx2Factory as unknown as {_ktxLib?: unknown})._ktxLib = await loadLibKtx();
    });

    it("adds, finds, deletes, and round-trips string and byte pairs", () => {
        const texture = factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(8, 8))).toBe(KtxErrorCode.SUCCESS);

        // Use a custom key for the string value: libktx writes KTXwriter itself
        // when saving, so a deleted KTXwriter would reappear after writeToMemory.
        expect(texture.addKVPairString("MyApp.author", "ris-ktx2-ts")).toBe(KtxErrorCode.SUCCESS);
        expect(texture.findKeyValue("MyApp.author")).toBe("ris-ktx2-ts");

        const bytes = new Uint8Array([1, 2, 3, 4]);
        expect(texture.addKVPairByte("MyApp.customData", bytes)).toBe(KtxErrorCode.SUCCESS);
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

    it("returns INVALID_VALUE when the key is empty", () => {
        const texture = factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.addKVPairString("", "x")).toBe(KtxErrorCode.INVALID_VALUE);
        texture.delete();
    });

    it("round-trips KTXwriter and KTXorientation through kvData", () => {
        const texture = factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM});
        expect(texture.setImageFromMemory(0, 0, 0, gradient(8, 8))).toBe(KtxErrorCode.SUCCESS);
        expect(texture.kvData).toEqual({});

        expect(texture.addKVPairString("KTXwriter", "ris-ktx2-ts")).toBe(KtxErrorCode.SUCCESS);
        expect(texture.addKVPairString("KTXorientation", "rd")).toBe(KtxErrorCode.SUCCESS);
        // kvData is a load-time snapshot; addKVPair does not update it.
        expect(texture.kvData).toEqual({});

        const bytes = (texture.writeToMemory() as Uint8Array).slice();
        texture.delete();

        const loaded = factory.createFromBuffer(bytes);
        expect(loaded.kvData.KTXorientation).toBe("rd");
        expect(loaded.kvData.KTXwriter).toContain("ris-ktx2-ts");
        loaded.delete();
    });
});
