import {readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {afterEach, describe, expect, it, vi} from "vitest";
import {createKtxModuleAsync} from "../src/create-ktx-module-async";

// The real ris_ktx2.wasm and the generated ES module glue, loaded in Node.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wasmFile = resolve(root, "ris_ktx2.wasm");

describe("createKtxModuleAsync with the real ris_ktx2 wasm", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("loads ris_ktx2.wasm next to the package by default, without eval of the glue", async () => {
        const lib = await createKtxModuleAsync();
        expect(typeof lib.Ktx2Texture).toBe("function");
        expect(lib.KtxErrorCode).toBeDefined();
    });

    it("uses wasmBinary without fetching", async () => {
        const fetchSpy = vi.fn();
        vi.stubGlobal("fetch", fetchSpy);

        const lib = await createKtxModuleAsync({wasmBinary: readFileSync(wasmFile)});

        expect(typeof lib.Ktx2Texture).toBe("function");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("accepts an ArrayBuffer for wasmBinary", async () => {
        const bytes = readFileSync(wasmFile);
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        const lib = await createKtxModuleAsync({wasmBinary: buffer});
        expect(typeof lib.Ktx2Texture).toBe("function");
    });

    it("reads a file: wasmUrl in Node", async () => {
        const lib = await createKtxModuleAsync({wasmUrl: pathToFileURL(wasmFile)});
        expect(typeof lib.Ktx2Texture).toBe("function");
    });

    it("fetches an http wasmUrl", async () => {
        const bytes = readFileSync(wasmFile);
        const fetchSpy = vi.fn(async () => new Response(bytes, {status: 200}));
        vi.stubGlobal("fetch", fetchSpy);

        const lib = await createKtxModuleAsync({wasmUrl: "https://example.com/assets/ris_ktx2.wasm"});

        expect(fetchSpy).toHaveBeenCalledWith("https://example.com/assets/ris_ktx2.wasm");
        expect(typeof lib.Ktx2Texture).toBe("function");
    });

    it("rejects with the URL when the wasm cannot be fetched", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response("", {status: 404, statusText: "Not Found"})));

        await expect(createKtxModuleAsync({wasmUrl: "https://example.com/missing.wasm"}))
            .rejects.toThrow('Failed to fetch ris_ktx2.wasm from "https://example.com/missing.wasm": HTTP 404 Not Found');
    });

    it("does not leak threaded onto the Emscripten module", async () => {
        const lib = await createKtxModuleAsync({threaded: false});
        expect("threaded" in lib).toBe(false);
    });

    it("lets other options override the Emscripten module", async () => {
        const print = vi.fn();
        const lib = await createKtxModuleAsync({print});
        expect(lib.print).toBe(print);
    });
});
