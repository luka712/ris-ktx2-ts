import {readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {beforeEach, describe, expect, it, vi} from "vitest";

const createSingleThreadedModule = vi.hoisted(() => vi.fn());
const createMultiThreadedModule = vi.hoisted(() => vi.fn());

vi.mock("../ris_ktx2.mjs", () => ({
    default: (...args: unknown[]) => createSingleThreadedModule(...args),
}));
vi.mock("../ris_ktx2_mt.mjs", () => ({
    default: (...args: unknown[]) => createMultiThreadedModule(...args),
}));

import {createKtxModuleAsync} from "../src/create-ktx-module-async";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stWasmBytes = readFileSync(resolve(root, "ris_ktx2.wasm"));
const mtWasmBytes = readFileSync(resolve(root, "ris_ktx2_mt.wasm"));

/** Bytes handed to WebAssembly.instantiate by the instantiateWasm callback passed to the glue. */
async function instantiatedBytes(passed: Record<string, unknown>): Promise<Buffer> {
    const instantiateWasm = passed.instantiateWasm as (imports: WebAssembly.Imports, cb: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => unknown;
    let bytes: Buffer | undefined;
    const spy = vi.spyOn(WebAssembly, "instantiate").mockImplementation((async (b: BufferSource) => {
        bytes = Buffer.from(b as Uint8Array);
        return {instance: {}, module: {}};
    }) as any);
    instantiateWasm({}, () => {});
    await Promise.resolve();
    spy.mockRestore();
    return bytes!;
}

describe("createKtxModuleAsync threaded option", () => {
    beforeEach(() => {
        createSingleThreadedModule.mockReset();
        createMultiThreadedModule.mockReset();
    });

    it("selects ris_ktx2.mjs and ris_ktx2.wasm by default without leaking threaded", async () => {
        const fakeModule = {kind: "st"};
        createSingleThreadedModule.mockResolvedValue(fakeModule);

        const mod = await createKtxModuleAsync({print: () => {}});

        expect(mod).toBe(fakeModule);
        expect(createSingleThreadedModule).toHaveBeenCalledTimes(1);
        expect(createMultiThreadedModule).not.toHaveBeenCalled();

        const passed = createSingleThreadedModule.mock.calls[0][0] as Record<string, unknown>;
        expect("threaded" in passed).toBe(false);
        expect(typeof passed.print).toBe("function");
        expect(Buffer.compare(await instantiatedBytes(passed), stWasmBytes)).toBe(0);
    });

    it("selects ris_ktx2_mt.mjs and ris_ktx2_mt.wasm when threaded is true without leaking threaded", async () => {
        const fakeModule = {kind: "mt"};
        createMultiThreadedModule.mockResolvedValue(fakeModule);

        const mod = await createKtxModuleAsync({threaded: true, print: () => {}});

        expect(mod).toBe(fakeModule);
        expect(createMultiThreadedModule).toHaveBeenCalledTimes(1);
        expect(createSingleThreadedModule).not.toHaveBeenCalled();

        const passed = createMultiThreadedModule.mock.calls[0][0] as Record<string, unknown>;
        expect("threaded" in passed).toBe(false);
        expect(typeof passed.print).toBe("function");
        expect(Buffer.compare(await instantiatedBytes(passed), mtWasmBytes)).toBe(0);
    });

    it("respects custom wasmBinary when threaded is true", async () => {
        const fakeModule = {kind: "mt-custom"};
        createMultiThreadedModule.mockResolvedValue(fakeModule);
        const customBytes = new Uint8Array([0, 97, 115, 109]);

        const mod = await createKtxModuleAsync({threaded: true, wasmBinary: customBytes});

        expect(mod).toBe(fakeModule);
        const passed = createMultiThreadedModule.mock.calls[0][0] as Record<string, unknown>;
        expect("threaded" in passed).toBe(false);
        expect(await instantiatedBytes(passed)).toEqual(Buffer.from(customBytes));
    });
});
