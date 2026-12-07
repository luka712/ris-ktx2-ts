import {readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {afterEach, describe, expect, it, vi} from "vitest";
import {createKtxModuleAsync} from "../src/createKtxModuleAsync";
// @ts-expect-error plain JavaScript script, no declaration file
import {generateLibktxModule} from "../scripts/make-libktx-module.mjs";

// The real libktx.wasm and the generated ES module glue, loaded in Node.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wasmFile = resolve(root, "libktx.wasm");

describe("createKtxModuleAsync with the real libktx wasm", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("loads libktx.wasm next to the package by default, without eval of the glue", async () => {
        const lib = await createKtxModuleAsync();
        expect(typeof lib.texture).toBe("function");
        expect(lib.ErrorCode).toBeDefined();
    });

    it("uses wasmBinary without fetching", async () => {
        const fetchSpy = vi.fn();
        vi.stubGlobal("fetch", fetchSpy);

        const lib = await createKtxModuleAsync({wasmBinary: readFileSync(wasmFile)});

        expect(typeof lib.texture).toBe("function");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("accepts an ArrayBuffer for wasmBinary", async () => {
        const bytes = readFileSync(wasmFile);
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        const lib = await createKtxModuleAsync({wasmBinary: buffer});
        expect(typeof lib.texture).toBe("function");
    });

    it("reads a file: wasmUrl in Node", async () => {
        const lib = await createKtxModuleAsync({wasmUrl: pathToFileURL(wasmFile)});
        expect(typeof lib.texture).toBe("function");
    });

    it("fetches an http wasmUrl", async () => {
        const bytes = readFileSync(wasmFile);
        const fetchSpy = vi.fn(async () => new Response(bytes, {status: 200}));
        vi.stubGlobal("fetch", fetchSpy);

        const lib = await createKtxModuleAsync({wasmUrl: "https://example.com/assets/libktx.wasm"});

        expect(fetchSpy).toHaveBeenCalledWith("https://example.com/assets/libktx.wasm");
        expect(typeof lib.texture).toBe("function");
    });

    it("rejects with the URL when the wasm cannot be fetched", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response("", {status: 404, statusText: "Not Found"})));

        await expect(createKtxModuleAsync({wasmUrl: "https://example.com/missing.wasm"}))
            .rejects.toThrow('Failed to fetch libktx.wasm from "https://example.com/missing.wasm": HTTP 404 Not Found');
    });

    it("lets other options override the Emscripten module", async () => {
        const print = vi.fn();
        const lib = await createKtxModuleAsync({print});
        expect(lib.print).toBe(print);
    });
});

describe("libktx.mjs", () => {
    it("is up to date with libktx.js and has no CommonJS export tail", () => {
        const generated = generateLibktxModule(readFileSync(resolve(root, "libktx.js"), "utf8"));
        expect(readFileSync(resolve(root, "libktx.mjs"), "utf8")).toBe(generated);
        expect(generated).not.toContain("module.exports");
        expect(generated).not.toMatch(/\brequire\(/);
        expect(generated.trimEnd().endsWith("export default LIBKTX;")).toBe(true);
    });
});
