import {Ktx2TextureImpl} from "../src/ktx2-texture-impl";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";

const createKtxModuleAsync = vi.hoisted(() => vi.fn());
vi.mock("../src/create-ktx-module-async", () => ({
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

/** Minimal stand-in for Emscripten's GL registry. */
function createMockGL() {
    const contexts: Array<{GLctx: unknown} | null> = [null];
    return {
        contexts,
        currentContext: null as {GLctx: unknown} | null,
        registerContext: vi.fn((ctx: unknown) => {
            contexts.push({GLctx: ctx});
            return contexts.length - 1;
        }),
        makeContextCurrent: vi.fn(function (this: unknown, handle: number) {
            return handle;
        }),
    };
}

/** Minimal stand-in for the libktx Embind module. */
function createMockKtxLib(options: {baseWidth?: number} = {}) {
    const created: Array<{input: unknown; deleted: boolean}> = [];
    const createInfos: Array<{deleted: boolean}> = [];

    class MockTexture {
        public baseWidth = options.baseWidth ?? 16;
        private readonly record: {input: unknown; deleted: boolean};

        constructor(input: unknown) {
            this.record = {input, deleted: false};
            created.push(this.record);
        }

        static create(info: unknown) { return new MockTexture(info); }
        static createFromMemory(bytes: unknown) { return new MockTexture(bytes); }
        isValid() { return this.baseWidth !== 0; }
        getLastError() { return {value: 1}; }
        getWidth() { return this.baseWidth; }
        getHeight() { return 8; }
        getDataSize() { return 512; }
        getVkFormat() { return VkFormat.R8G8B8A8_SRGB; }
        needsTranscoding() { return false; }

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
        public generateMipmaps?: boolean;
        public vkFormat?: number;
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
        Ktx2Texture: MockTexture,
        TextureCreateInfo: MockCreateInfo,
        TextureCreateStorage: {NoStorage: {value: 0}, AllocStorage: {value: 1}},
        GL: createMockGL(),
    };
}

function resetFactoryCache() {
    const statics = Ktx2Factory as unknown as {ktxLib?: unknown; ktxLibPromise?: unknown};
    statics.ktxLib = undefined;
    statics.ktxLibPromise = undefined;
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
            afterEach(() => {
                Ktx2TextureImpl.glContext = undefined;
                Ktx2TextureImpl.gpuDevice = undefined;
            });

            it("sets the WebGL context used by glUpload", async () => {
                const gl = {} as WebGL2RenderingContext;
                const lib = createMockKtxLib();
                createKtxModuleAsync.mockResolvedValue(lib);

                await new Ktx2Factory().initializeAsync({preinitializedWebGLContext: gl});

                expect(Ktx2TextureImpl.glContext).toBe(gl);
                expect(createKtxModuleAsync).toHaveBeenCalledWith(expect.objectContaining({preinitializedWebGLContext: gl}));
                expect(lib.GL.registerContext).toHaveBeenCalledWith(gl, {majorVersion: 1});
                expect(lib.GL.makeContextCurrent).toHaveBeenCalledWith(1);
                expect(lib.preinitializedWebGLContext).toBe(gl);
            });

            it("switches to the context of a later call without reloading the module", async () => {
                const lib = createMockKtxLib();
                createKtxModuleAsync.mockResolvedValue(lib);
                const factory = new Ktx2Factory();
                const first = {} as WebGL2RenderingContext;
                const second = {} as WebGLRenderingContext;

                await factory.initializeAsync({preinitializedWebGLContext: first});
                await factory.initializeAsync({preinitializedWebGLContext: second});

                expect(createKtxModuleAsync).toHaveBeenCalledTimes(1);
                expect(Ktx2TextureImpl.glContext).toBe(second);
                expect(lib.preinitializedWebGLContext).toBe(second);
                expect(lib.GL.registerContext).toHaveBeenCalledTimes(2);
                expect(lib.GL.makeContextCurrent).toHaveBeenLastCalledWith(2);

                await factory.initializeAsync({preinitializedWebGLContext: first});
                expect(lib.GL.registerContext).toHaveBeenCalledTimes(2);
                expect(lib.GL.makeContextCurrent).toHaveBeenLastCalledWith(1);
            });

            it("reuses a registered context when GL.contexts is an object, as in the multi-threaded build", async () => {
                const lib = createMockKtxLib();
                const contexts: Record<number, {GLctx: unknown} | null> = {};
                let nextHandle = 5254192;
                Object.assign(lib.GL, {
                    contexts,
                    registerContext: vi.fn((ctx: unknown) => {
                        const handle = nextHandle;
                        nextHandle += 16;
                        contexts[handle] = {GLctx: ctx};
                        return handle;
                    }),
                });
                createKtxModuleAsync.mockResolvedValue(lib);
                const factory = new Ktx2Factory();
                const first = {} as WebGL2RenderingContext;
                const second = {} as WebGL2RenderingContext;

                await factory.initializeAsync({threaded: true, preinitializedWebGLContext: first});
                await factory.initializeAsync({preinitializedWebGLContext: second});
                await factory.initializeAsync({preinitializedWebGLContext: first});

                expect(lib.GL.registerContext).toHaveBeenCalledTimes(2);
                expect(lib.GL.makeContextCurrent).toHaveBeenLastCalledWith(5254192);
                expect(Ktx2TextureImpl.glContext).toBe(first);
            });

            it("sets the GPUDevice used by gpuUpload", async () => {
                createKtxModuleAsync.mockResolvedValue(createMockKtxLib());
                const device = {} as GPUDevice;

                await new Ktx2Factory().initializeAsync({preinitializedGPUDevice: device});

                expect(Ktx2TextureImpl.gpuDevice).toBe(device);
            });

            it("passes preinitializedGPUDevice as preinitializedWebGPUDevice to the module loader", async () => {
                const lib = createMockKtxLib();
                createKtxModuleAsync.mockResolvedValue(lib);
                const device = {} as GPUDevice;

                await new Ktx2Factory().initializeAsync({preinitializedGPUDevice: device});

                expect(createKtxModuleAsync).toHaveBeenCalledWith(expect.objectContaining({preinitializedWebGPUDevice: device}));
                expect(lib.preinitializedWebGPUDevice).toBe(device);
            });

            it("switches to the GPUDevice of a later call without reloading the module", async () => {
                const lib = createMockKtxLib();
                createKtxModuleAsync.mockResolvedValue(lib);
                const factory = new Ktx2Factory();
                const first = {} as GPUDevice;
                const second = {} as GPUDevice;

                await factory.initializeAsync({preinitializedGPUDevice: first});
                await factory.initializeAsync({preinitializedGPUDevice: second});

                expect(createKtxModuleAsync).toHaveBeenCalledTimes(1);
                expect(Ktx2TextureImpl.gpuDevice).toBe(second);
                expect(lib.preinitializedWebGPUDevice).toBe(second);
            });

            it("leaves glContext unchanged when no context is passed", async () => {
                createKtxModuleAsync.mockResolvedValue(createMockKtxLib());

                await new Ktx2Factory().initializeAsync();
                await new Ktx2Factory().initializeAsync({preinitializedWebGLContext: null});

                expect(Ktx2TextureImpl.glContext).toBeUndefined();
            });
        });

        it("passes wasmUrl and wasmBinary to the module loader", async () => {
            const lib = createMockKtxLib();
            createKtxModuleAsync.mockResolvedValue(lib);
            const wasmUrl = new URL("https://example.com/libktx.wasm");
            const wasmBinary = new Uint8Array([0, 97, 115, 109]);

            await new Ktx2Factory().initializeAsync({wasmUrl, wasmBinary});

            expect(createKtxModuleAsync).toHaveBeenCalledWith({wasmUrl, wasmBinary, threaded: undefined});
        });

        it("passes threaded: true to the module loader", async () => {
            createKtxModuleAsync.mockResolvedValue(createMockKtxLib());

            await new Ktx2Factory().initializeAsync({threaded: true});

            expect(createKtxModuleAsync).toHaveBeenCalledWith({wasmUrl: undefined, wasmBinary: undefined, threaded: true});
        });

        it("loads from the default location when no wasm option is passed", async () => {
            createKtxModuleAsync.mockResolvedValue(createMockKtxLib());

            await new Ktx2Factory().initializeAsync();

            expect(createKtxModuleAsync).toHaveBeenCalledWith({wasmUrl: undefined, wasmBinary: undefined, threaded: undefined});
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

            expect(lib.createInfos[0]).toMatchObject({numLayers: 1, numFaces: 1, baseDepth: 1, numDimensions: 2, isArray: false});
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


        it("passes any VkFormat directly to TextureCreateInfo", async () => {
            const {factory, lib} = await initializedFactory();

            factory.create({baseWidth: 4, baseHeight: 4, vkFormat: VkFormat.R16G16B16A16_SFLOAT});

            expect(lib.createInfos[0]).toMatchObject({vkFormat: VkFormat.R16G16B16A16_SFLOAT});
            expect(lib.createInfos[0].deleted).toBe(true);
        });

        it("creates a 1D texture when numDimensions is 1", async () => {
            const {factory, lib} = await initializedFactory();

            const texture = factory.create({baseWidth: 16, baseHeight: 1, numDimensions: 1});

            expect(lib.createInfos[0]).toMatchObject({baseWidth: 16, baseHeight: 1, baseDepth: 1, numDimensions: 1});
            expect(texture.baseDepth).toBe(0);
        });

        it("creates a 3D texture and infers numDimensions 3 when baseDepth > 1", async () => {
            const {factory, lib} = await initializedFactory();

            const texture = factory.create({baseWidth: 4, baseHeight: 4, baseDepth: 8});

            expect(lib.createInfos[0]).toMatchObject({baseDepth: 8, numDimensions: 3});
            expect(texture.baseDepth).toBe(8);
        });

        it("passes generateMipmaps to TextureCreateInfo", async () => {
            const {factory, lib} = await initializedFactory();

            factory.create({baseWidth: 4, baseHeight: 4, generateMipmaps: true});

            expect(lib.createInfos[0]).toMatchObject({generateMipmaps: true});
        });

        it("frees the create info when native create fails", async () => {
            const {factory, lib} = await initializedFactory(createMockKtxLib({baseWidth: 0}));

            expect(() => factory.create({baseWidth: 4, baseHeight: 4})).toThrow(/could not create texture/);
            expect(lib.createInfos[0].deleted).toBe(true);
        });
    });
});
