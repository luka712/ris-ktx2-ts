import {Ktx2Texture} from "../src/Ktx2Texture";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";

const createKtxModuleAsync = vi.hoisted(() => vi.fn());
vi.mock("../src/createKtxModuleAsync", () => ({
    createKtxModuleAsync: (...args: unknown[]) => createKtxModuleAsync(...args),
}));

import {Ktx2Factory, VkFormat} from "../src";

const KTX2_IDENTIFIER = [0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A];

function ktx2File(numLevels = 3): Uint8Array {
    const count = Math.max(1, numLevels);
    const bytes = new Uint8Array(80 + count * 24);
    bytes.set(KTX2_IDENTIFIER, 0);
    new DataView(bytes.buffer).setUint32(40, numLevels, true);
    return bytes;
}

/** Minimal stand-in for the libktx Embind module. */
function createMockKtxLib(options: {baseWidth?: number} = {}) {
    const created: Array<{input: unknown; deleted: boolean}> = [];
    const createInfos: Array<{deleted: boolean}> = [];

    class MockTexture {
        public baseWidth = options.baseWidth ?? 16;
        public baseHeight = 8;
        public dataSize = 512;
        public vkFormat = VkFormat.R8G8B8A8_SRGB;
        public needsTranscoding = false;
        private readonly record: {input: unknown; deleted: boolean};

        constructor(input: unknown) {
            this.record = {input, deleted: false};
            created.push(this.record);
        }

        delete() {
            this.record.deleted = true;
        }
    }

    class MockCreateInfo {
        public numLevels?: number;
        public numLayers?: number;
        public numFaces?: number;
        public baseDepth?: number;
        public numDimensions?: number;
        public isArray?: boolean;
        public isCubemap?: boolean;
        public deleted = false;

        constructor() {
            createInfos.push(this);
        }

        delete() {
            this.deleted = true;
        }
    }

    return {
        created,
        createInfos,
        texture: MockTexture,
        textureCreateInfo: MockCreateInfo,
        VkFormat: {R8G8B8A8_UNORM: {value: 37}, R8G8B8A8_SRGB: {value: 43}},
        TextureCreateStorageEnum: {NO_STORAGE: {value: 0}, ALLOC_STORAGE: {value: 1}},
    };
}

function resetFactoryCache() {
    const statics = Ktx2Factory as unknown as {_ktxLib?: unknown; _ktxLibPromise?: unknown};
    statics._ktxLib = undefined;
    statics._ktxLibPromise = undefined;
}

async function initializedFactory(lib = createMockKtxLib()) {
    createKtxModuleAsync.mockResolvedValue(lib);
    const factory = new Ktx2Factory();
    await factory.initializeAsync();
    return {factory, lib};
}

describe("Ktx2Factory", () => {
    beforeEach(() => {
        resetFactoryCache();
        createKtxModuleAsync.mockReset();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe("initializeAsync", () => {
        describe("preinitializedWebGLContext", () => {
            class FakeWebGL2 {}
            class FakeWebGL1 {}

            function libWithGl() {
                let next = 1;
                const GL = {
                    registerContext: vi.fn(() => next++),
                    makeContextCurrent: vi.fn(),
                };
                return {...createMockKtxLib(), GL};
            }

            it("registers a WebGL2 context with majorVersion 2 and makes the handle current", async () => {
                vi.stubGlobal("WebGL2RenderingContext", FakeWebGL2);
                const lib = libWithGl();
                createKtxModuleAsync.mockResolvedValue(lib);
                const gl = new FakeWebGL2() as unknown as WebGL2RenderingContext;

                await new Ktx2Factory().initializeAsync({preinitializedWebGLContext: gl});

                expect(lib.GL.registerContext).toHaveBeenCalledWith(gl, {majorVersion: 2});
                expect(lib.GL.makeContextCurrent).toHaveBeenCalledWith(1);
            });

            it("registers a WebGL1 context with majorVersion 1", async () => {
                vi.stubGlobal("WebGL2RenderingContext", FakeWebGL2);
                const lib = libWithGl();
                createKtxModuleAsync.mockResolvedValue(lib);
                const gl = new FakeWebGL1() as unknown as WebGLRenderingContext;

                await new Ktx2Factory().initializeAsync({preinitializedWebGLContext: gl});

                expect(lib.GL.registerContext).toHaveBeenCalledWith(gl, {majorVersion: 1});
            });

            it("switches to the context of a later call without reloading the module", async () => {
                vi.stubGlobal("WebGL2RenderingContext", FakeWebGL2);
                const lib = libWithGl();
                createKtxModuleAsync.mockResolvedValue(lib);
                const factory = new Ktx2Factory();
                const first = new FakeWebGL2() as unknown as WebGL2RenderingContext;
                const second = new FakeWebGL2() as unknown as WebGL2RenderingContext;

                await factory.initializeAsync({preinitializedWebGLContext: first});
                await factory.initializeAsync({preinitializedWebGLContext: second});

                expect(createKtxModuleAsync).toHaveBeenCalledTimes(1);
                expect(lib.GL.registerContext).toHaveBeenLastCalledWith(second, {majorVersion: 2});
                expect(lib.GL.makeContextCurrent).toHaveBeenLastCalledWith(2);
            });

            it("sets the GPUDevice used by gpuUpload", async () => {
                createKtxModuleAsync.mockResolvedValue(libWithGl());
                const device = {} as GPUDevice;

                await new Ktx2Factory().initializeAsync({preinitializedGPUDevice: device});

                expect(Ktx2Texture.gpuDevice).toBe(device);
                Ktx2Texture.gpuDevice = undefined;
            });

            it("does not touch GL when no context is passed", async () => {
                const lib = libWithGl();
                createKtxModuleAsync.mockResolvedValue(lib);

                await new Ktx2Factory().initializeAsync();
                await new Ktx2Factory().initializeAsync({preinitializedWebGLContext: null});

                expect(lib.GL.registerContext).not.toHaveBeenCalled();
                expect(lib.GL.makeContextCurrent).not.toHaveBeenCalled();
            });
        });

        it("passes wasmUrl and wasmBinary to the module loader", async () => {
            const lib = createMockKtxLib();
            createKtxModuleAsync.mockResolvedValue(lib);
            const wasmUrl = new URL("https://example.com/libktx.wasm");
            const wasmBinary = new Uint8Array([0, 97, 115, 109]);

            await new Ktx2Factory().initializeAsync({wasmUrl, wasmBinary});

            expect(createKtxModuleAsync).toHaveBeenCalledWith({wasmUrl, wasmBinary});
        });

        it("loads from the default location when no wasm option is passed", async () => {
            createKtxModuleAsync.mockResolvedValue(createMockKtxLib());

            await new Ktx2Factory().initializeAsync();

            expect(createKtxModuleAsync).toHaveBeenCalledWith({wasmUrl: undefined, wasmBinary: undefined});
        });

        it("shares one load between concurrent calls and factories", async () => {
            let resolve!: (lib: unknown) => void;
            createKtxModuleAsync.mockReturnValue(new Promise(r => (resolve = r)));

            const first = new Ktx2Factory().initializeAsync();
            const second = new Ktx2Factory().initializeAsync();
            resolve(createMockKtxLib());
            await Promise.all([first, second]);
            await new Ktx2Factory().initializeAsync();

            expect(createKtxModuleAsync).toHaveBeenCalledOnce();
        });

        it("clears the cached load after a failure so a later call can retry", async () => {
            createKtxModuleAsync.mockRejectedValueOnce(new Error("network down"));
            const factory = new Ktx2Factory();

            await expect(factory.initializeAsync()).rejects.toThrow("network down");

            createKtxModuleAsync.mockResolvedValueOnce(createMockKtxLib());
            await expect(factory.initializeAsync()).resolves.toBeUndefined();
            expect(createKtxModuleAsync).toHaveBeenCalledTimes(2);
        });

        it("makes other methods throw a clear error before initialization", async () => {
            const factory = new Ktx2Factory();

            expect(() => factory.createFromBuffer(ktx2File())).toThrow(/not initialized/);
            expect(() => factory.create({baseWidth: 4, baseHeight: 4})).toThrow(/not initialized/);
            await expect(factory.loadAsync("/a.ktx2")).rejects.toThrow(/not initialized/);
        });
    });

    describe("loadAsync", () => {
        it("throws with the URL and HTTP status when the response is not ok", async () => {
            const {factory} = await initializedFactory();
            vi.stubGlobal("fetch", vi.fn(async () => new Response("missing", {status: 404, statusText: "Not Found"})));

            await expect(factory.loadAsync("/textures/missing.ktx2"))
                .rejects.toThrow('Failed to fetch "/textures/missing.ktx2": HTTP 404 Not Found');
        });

        it("loads a fetched KTX2 file and keeps the URL as filePath", async () => {
            const {factory, lib} = await initializedFactory();
            vi.stubGlobal("fetch", vi.fn(async () => new Response(ktx2File(5))));

            const texture = await factory.loadAsync("/textures/ok.ktx2");

            expect(texture.filePath).toBe("/textures/ok.ktx2");
            expect(texture.numLevels).toBe(5);
            expect(lib.created).toHaveLength(1);
        });

        it("loads a File and uses its name as filePath", async () => {
            const {factory} = await initializedFactory();
            const file = new File([ktx2File(2) as BlobPart], "local.ktx2");

            const texture = await factory.loadAsync(file);

            expect(texture.filePath).toBe("local.ktx2");
            expect(texture.numLevels).toBe(2);
        });

        it("throws and frees the native texture when libktx cannot read the data", async () => {
            const {factory, lib} = await initializedFactory(createMockKtxLib({baseWidth: 0}));
            vi.stubGlobal("fetch", vi.fn(async () => new Response(ktx2File())));

            await expect(factory.loadAsync("/truncated.ktx2")).rejects.toThrow(/could not read "\/truncated.ktx2"/);
            expect(lib.created[0].deleted).toBe(true);
        });
    });

    describe("createFromBuffer", () => {
        it("accepts a DataView and passes libktx a Uint8Array over the same bytes", async () => {
            const {factory, lib} = await initializedFactory();
            const file = ktx2File(4);
            const padded = new Uint8Array(file.byteLength + 16);
            padded.set(file, 16);

            const texture = factory.createFromBuffer(new DataView(padded.buffer, 16, file.byteLength));

            const input = lib.created[0].input as Uint8Array;
            expect(input).toBeInstanceOf(Uint8Array);
            expect(input.buffer).toBe(padded.buffer);
            expect(input.byteOffset).toBe(16);
            expect(input.byteLength).toBe(file.byteLength);
            expect(texture.numLevels).toBe(4);
        });
    });

    describe("create", () => {
        it("creates a texture with the requested levels and frees the create info", async () => {
            const {factory, lib} = await initializedFactory();

            const texture = factory.create({baseWidth: 4, baseHeight: 4, numLevels: 3});

            expect(texture.numLevels).toBe(3);
            expect(lib.createInfos).toHaveLength(1);
            expect(lib.createInfos[0].deleted).toBe(true);
        });

        it("creates a single layer texture by default", async () => {
            const {factory, lib} = await initializedFactory();

            const texture = factory.create({baseWidth: 4, baseHeight: 4});

            expect(lib.createInfos[0]).toMatchObject({numLayers: 1, numFaces: 1, baseDepth: 1, numDimensions: 2, isArray: false, isCubemap: false});
            expect(texture.numLayers).toBe(1);
            expect(texture.numFaces).toBe(1);
            expect(texture.isCubemap).toBe(false);
        });

        it("creates a 2D texture array when isArray is set", async () => {
            const {factory, lib} = await initializedFactory();

            const texture = factory.create({baseWidth: 4, baseHeight: 4, numLayers: 4, isArray: true});

            expect(lib.createInfos[0]).toMatchObject({numLayers: 4, isArray: true});
            expect(texture.numLayers).toBe(4);
            expect(texture.isArray).toBe(true);
        });

        it("creates a cubemap when isCubemap is set", async () => {
            const {factory, lib} = await initializedFactory();

            const texture = factory.create({baseWidth: 4, baseHeight: 4, numFaces: 6, isCubemap: true});

            expect(lib.createInfos[0]).toMatchObject({numFaces: 6, isCubemap: true});
            expect(texture.numFaces).toBe(6);
            expect(texture.isCubemap).toBe(true);
        });


        it("throws for an unsupported VkFormat and still frees the create info", async () => {
            const {factory, lib} = await initializedFactory();

            expect(() => factory.create({baseWidth: 4, baseHeight: 4, vkFormat: VkFormat.BC7_UNORM_BLOCK}))
                .toThrow(/Unsupported VkFormat: BC7_UNORM_BLOCK/);
            expect(lib.createInfos[0].deleted).toBe(true);
        });
    });
});
