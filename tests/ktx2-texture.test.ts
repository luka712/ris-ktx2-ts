import {afterEach, describe, it, expect, vi} from "vitest";
import {Ktx2TextureImpl} from "../src/ktx2-texture-impl";
import {
    KtxAstcQualityLevel,
    KtxAstcBlockDimension,
    KtxAstcEncoderMode,
    KtxErrorCode,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
    KtxUastcFlags,
    VkFormat,
    type KtxBasisParams,
    type KtxTextureCreateInfo,
    KtxDFTransfer,
    KtxDFModel,
    KtxDFPrimaries,
} from "../src";

type MockTexture = {
    baseWidth: number;
    baseHeight: number;
    dataSize: number;
    vkFormat: VkFormat;
    needsTranscoding: any;
    getImage: ReturnType<typeof vi.fn>;
    transcodeBasis: ReturnType<typeof vi.fn>;
    compressBasisEx: ReturnType<typeof vi.fn>;
    compressAstcEx: ReturnType<typeof vi.fn>;
    glUpload: ReturnType<typeof vi.fn>;
    wgpuUpload: ReturnType<typeof vi.fn>;
    decodeAstc: ReturnType<typeof vi.fn>;
    createCopy: ReturnType<typeof vi.fn>;
    setImageFromMemory: ReturnType<typeof vi.fn>;
    writeToMemory: ReturnType<typeof vi.fn>;
    deflateZlib: ReturnType<typeof vi.fn>;
    deflateZstd: ReturnType<typeof vi.fn>;
    addKVPairString: ReturnType<typeof vi.fn>;
    addKVPair: ReturnType<typeof vi.fn>;
    deleteKVPair: ReturnType<typeof vi.fn>;
    findValue: ReturnType<typeof vi.fn>;
    isCompressed?: ReturnType<typeof vi.fn>;
    getNumDimensions?: ReturnType<typeof vi.fn>;
    getColorModel?: ReturnType<typeof vi.fn>;
    getPrimaries?: ReturnType<typeof vi.fn>;
    getPremultipliedAlpha?: ReturnType<typeof vi.fn>;
    getNumComponents?: ReturnType<typeof vi.fn>;
    getRowPitch?: ReturnType<typeof vi.fn>;
    getImageSize?: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
};

class BasisParams {
    verbose?: boolean;
    uastc?: boolean;
    compressionLevel?: number;
    uastcRDO?: boolean;
    uastcRDOQualityScalar?: number;
    noSSE?: boolean;
    qualityLevel?: number;
    threadCount?: number;
    uastcFlags?: number;
    normalMap?: boolean;
    inputSwizzle?: string;
    deleted = false;
    delete() {
        this.deleted = true;
    }
}

class AstcParams {
    static lastCreated?: AstcParams;
    verbose?: boolean;
    threadCount?: number;
    blockDimension?: unknown;
    mode?: unknown;
    qualityLevel?: unknown;
    normalMap?: boolean;
    inputSwizzle?: string;
    deleted = false;
    constructor() {
        AstcParams.lastCreated = this;
    }
    delete() {
        this.deleted = true;
    }
}

/** Embind-style enum objects: one `{value}` object per member name. */
function embindEnum(values: Record<string, number>): Record<string, {value: number}> {
    return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, {value: v}]));
}

/** Embind enum objects of `ris_ktx2`, keyed by the PascalCase member names. */
const ASTC_ENUMS = {
    AstcBlockDimension: embindEnum(Object.fromEntries(
        Object.keys(KtxAstcBlockDimension).filter(k => isNaN(Number(k)))
            .map(k => [k, KtxAstcBlockDimension[k as keyof typeof KtxAstcBlockDimension] as number]),
    )),
    AstcEncoderMode: embindEnum({Default: 0, Ldr: 1, Hdr: 2}),
    AstcQualityLevel: embindEnum({Fastest: 0, Fast: 10, Medium: 60, Thorough: 98, Exhaustive: 100}),
};

const GL_TEXTURE = {name: "webgl-texture"};
const GPU_TEXTURE = {label: "gpu-texture"};

/** A KTX2 header is 80 bytes, followed by a 24-byte level index per mip level. */
function headerWithLevels(numLevels: number): Uint8Array {
    const count = Math.max(1, numLevels);
    const buffer = new Uint8Array(80 + count * 24);
    new DataView(buffer.buffer).setUint32(40, numLevels, true);
    return buffer;
}

const KTX2_IDENTIFIER = [0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A];

function ktx2Header(numLevels: number): Uint8Array {
    const buffer = headerWithLevels(numLevels);
    buffer.set(KTX2_IDENTIFIER, 0);
    return buffer;
}

/** 80-byte KTX2 header plus a standard level index at byte 80, 24 bytes per level. */
function headerWithLevelIndices(
    levels: Array<{byteOffset: bigint; byteLength: bigint; uncompressedByteLength: bigint}>,
): Uint8Array {
    const buffer = new Uint8Array(80 + levels.length * 24);
    const view = new DataView(buffer.buffer);
    view.setUint32(40, levels.length, true);
    for (let i = 0; i < levels.length; i++) {
        const off = 80 + i * 24;
        view.setBigUint64(off, levels[i].byteOffset, true);
        view.setBigUint64(off + 8, levels[i].byteLength, true);
        view.setBigUint64(off + 16, levels[i].uncompressedByteLength, true);
    }
    return buffer;
}

/** Appends a KTX2 key/value data block after `header` and sets kvdByteOffset / kvdByteLength. */
function headerWithKvData(
    header: Uint8Array,
    pairs: Array<[string, string | Uint8Array]>,
): Uint8Array {
    const encoder = new TextEncoder();
    const entries: Uint8Array[] = [];
    let kvdLength = 0;
    for (const [key, value] of pairs) {
        const keyBytes = encoder.encode(key);
        const valueBytes = typeof value === "string" ? encoder.encode(value + "\0") : value;
        const keyAndValue = new Uint8Array(keyBytes.length + 1 + valueBytes.length);
        keyAndValue.set(keyBytes, 0);
        keyAndValue.set(valueBytes, keyBytes.length + 1);
        const pad = (4 - (keyAndValue.length % 4)) % 4;
        const entry = new Uint8Array(4 + keyAndValue.length + pad);
        new DataView(entry.buffer).setUint32(0, keyAndValue.length, true);
        entry.set(keyAndValue, 4);
        entries.push(entry);
        kvdLength += entry.length;
    }

    const kvdOffset = header.byteLength;
    const buffer = new Uint8Array(kvdOffset + kvdLength);
    buffer.set(header);
    let pos = kvdOffset;
    for (const entry of entries) {
        buffer.set(entry, pos);
        pos += entry.length;
    }
    const view = new DataView(buffer.buffer);
    view.setUint32(56, kvdOffset, true);
    view.setUint32(60, kvdLength, true);
    return buffer;
}

/** Appends a KTX2 data format descriptor after `header` and sets dfdByteOffset / dfdByteLength. */
function headerWithDfd(
    header: Uint8Array,
    blocks: Array<{vendorID: number; descriptorType: number; versionNumber: number; descriptorBlockSize?: number}>,
): Uint8Array {
    const blockBytes: Uint8Array[] = [];
    for (const block of blocks) {
        const size = block.descriptorBlockSize ?? 8;
        const bytes = new Uint8Array(size);
        const view = new DataView(bytes.buffer);
        view.setUint32(0, (block.vendorID & 0x1FFFF) | (block.descriptorType << 17), true);
        view.setUint32(4, (block.versionNumber & 0xFFFF) | (size << 16), true);
        blockBytes.push(bytes);
    }

    const dfdTotalSize = 4 + blockBytes.reduce((sum, block) => sum + block.length, 0);
    const dfdOffset = header.byteLength;
    const buffer = new Uint8Array(dfdOffset + dfdTotalSize);
    buffer.set(header);
    const view = new DataView(buffer.buffer);
    view.setUint32(48, dfdOffset, true);
    view.setUint32(52, dfdTotalSize, true);
    view.setUint32(dfdOffset, dfdTotalSize, true);
    let pos = dfdOffset + 4;
    for (const bytes of blockBytes) {
        buffer.set(bytes, pos);
        pos += bytes.length;
    }
    return buffer;
}

function createMockKtxTexture(overrides: Partial<MockTexture> = {}): MockTexture {
    const mock = {
        baseWidth: 512,
        baseHeight: 256,
        dataSize: 131072,
        vkFormat: VkFormat.R8G8B8A8_UNORM,
        needsTranscoding: true,
        getImage: vi.fn(() => new Uint8Array([1, 2, 3])),
        transcodeBasis: vi.fn(() => ({value: 0})),
        compressBasisEx: vi.fn(() => ({value: 0})),
        compressAstcEx: vi.fn(() => ({value: 0})),
        glUpload: vi.fn(() => ({error: 0, object: GL_TEXTURE, target: 0x0DE1, ktxError: {value: 0}})),
        wgpuUpload: vi.fn(() => ({error: 0, object: GPU_TEXTURE, target: "2d", ktxError: {value: 0}})),
        decodeAstc: vi.fn(() => ({value: 0})),
        createCopy: vi.fn(),
        setImageFromMemory: vi.fn(() => ({value: 0})),
        writeToMemory: vi.fn(() => new Uint8Array([9])),
        deflateZlib: vi.fn(() => ({value: 0})),
        deflateZstd: vi.fn(() => ({value: 0})),
        addKVPairString: vi.fn(() => ({value: 0})),
        addKVPair: vi.fn(() => ({value: 0})),
        deleteKVPair: vi.fn(),
        findValue: vi.fn(() => null),
        isCompressed: vi.fn(() => false),
        getNumDimensions: vi.fn(() => 2),
        getColorModel: vi.fn(() => ({value: KtxDFModel.RGBSDA})),
        getPrimaries: vi.fn(() => ({value: KtxDFPrimaries.BT709})),
        getPremultipliedAlpha: vi.fn(() => false),
        getNumComponents: vi.fn(() => 4),
        getRowPitch: vi.fn(() => 2048),
        getImageSize: vi.fn(() => 524288),
        delete: vi.fn(),
        ...overrides,
    } as MockTexture;
    if (typeof mock.needsTranscoding === "boolean") {
        const value = mock.needsTranscoding;
        mock.needsTranscoding = vi.fn(() => value);
    }
    Object.assign(mock, {
        getWidth(this: MockTexture) { return this.baseWidth; },
        getHeight(this: MockTexture) { return this.baseHeight; },
        getDataSize(this: MockTexture) { return this.dataSize; },
        getVkFormat(this: MockTexture) { return this.vkFormat; },
    });
    return mock;
}

function createMockKtxLib() {
    return {
        BasisParams,
        AstcParams,
        ...ASTC_ENUMS,
        TranscodeFormat: {
            BC7_RGBA: "bc7",
            ASTC_4x4_RGBA: "astc",
            BC3_RGBA: "bc3",
            ETC2_RGBA: "etc2",
            RGBA32: "rgba32",
            ETC1_RGB: "etc1",
            BC1_RGB: "bc1",
            ETC: "etc",
            BC1_OR_3: "bc1or3",
            BC4_R: "bc4",
            BC5_RG: "bc5",
            ETC2_EAC_R11: "eac-r11",
            ETC2_EAC_RG11: "eac-rg11",
            RGB565: "rgb565",
            BGR565: "bgr565",
            RGBA4444: "rgba4444",
        },
        TranscodeFlags: {
            TRANSCODE_ALPHA_DATA_TO_OPAQUE_FORMATS: "alpha-to-opaque",
        },
    };
}

function createTexture(
    native: MockTexture = createMockKtxTexture(),
    data: ArrayBufferView | KtxTextureCreateInfo | Ktx2TextureImpl = headerWithLevels(10),
    filePath?: string,
) {
    return new Ktx2TextureImpl(createMockKtxLib(), native, data, filePath);
}

describe("Ktx2TextureImpl", () => {
    describe("constructor", () => {
        it("reads dimensions, size, format, and file path from the native texture", () => {
            const native = createMockKtxTexture({
                baseWidth: 1920,
                baseHeight: 1080,
                dataSize: 262144,
                vkFormat: VkFormat.R8G8B8A8_SRGB,
            });
            const texture = createTexture(native, headerWithLevels(1), "textures/scene.ktx2");

            expect(texture.baseWidth).toBe(1920);
            expect(texture.baseHeight).toBe(1080);
            expect(texture.dataSize).toBe(262144);
            expect(texture.vkFormat).toBe(VkFormat.R8G8B8A8_SRGB);
            expect(texture.filePath).toBe("textures/scene.ktx2");
            expect(texture.needsTranscoding).toBe(true);
        });

        it("reads numLevels from the KTX2 header at byte 40", () => {
            const texture = createTexture(createMockKtxTexture(), headerWithLevels(11));
            expect(texture.numLevels).toBe(11);
        });

        it("reads numLevels from any ArrayBufferView, including DataView and offset views", () => {
            const header = ktx2Header(7);
            const padded = new Uint8Array(header.byteLength + 8);
            padded.set(header, 8);

            const fromDataView = createTexture(createMockKtxTexture(), new DataView(header.buffer));
            const fromOffsetView = createTexture(createMockKtxTexture(), padded.subarray(8));

            expect(fromDataView.numLevels).toBe(7);
            expect(fromOffsetView.numLevels).toBe(7);
        });

        it("reports the header levelCount as is, including 0", () => {
            const texture = createTexture(createMockKtxTexture(), ktx2Header(0));
            expect(texture.numLevels).toBe(0);
        });

        it("reads numLayers from the KTX2 header as is, including 0", () => {
            const header = ktx2Header(1);
            new DataView(header.buffer).setUint32(32, 4, true);
            expect(createTexture(createMockKtxTexture(), header).numLayers).toBe(4);
            expect(createTexture(createMockKtxTexture(), header).isArray).toBe(true);
            expect(createTexture(createMockKtxTexture(), ktx2Header(1)).numLayers).toBe(0);
            expect(createTexture(createMockKtxTexture(), ktx2Header(1)).isArray).toBe(false);
        });

        it("keeps numLayers on a copy and takes it from the create info", () => {
            const header = ktx2Header(1);
            new DataView(header.buffer).setUint32(32, 3, true);
            const source = createTexture(createMockKtxTexture(), header);
            expect(createTexture(createMockKtxTexture(), source).numLayers).toBe(3);
            expect(createTexture(createMockKtxTexture(), {baseWidth: 4, baseHeight: 4}).numLayers).toBe(1);
        });

        it("reads baseWidth, baseHeight, dataSize, and vkFormat live from the native texture", () => {
            const native = createMockKtxTexture({vkFormat: VkFormat.UNDEFINED, dataSize: 100});
            const texture = createTexture(native);

            native.vkFormat = VkFormat.BC7_UNORM_BLOCK;
            native.dataSize = 4096;
            native.baseWidth = 64;
            native.baseHeight = 32;

            expect(texture.vkFormat).toBe(VkFormat.BC7_UNORM_BLOCK);
            expect(texture.dataSize).toBe(4096);
            expect(texture.baseWidth).toBe(64);
            expect(texture.baseHeight).toBe(32);
        });

        it("reads numLevels from create info and defaults to 0 when omitted", () => {
            const fromInfo = createTexture(createMockKtxTexture(), {
                baseWidth: 8,
                baseHeight: 8,
                numLevels: 4,
            });
            const omitted = createTexture(createMockKtxTexture(), {
                baseWidth: 8,
                baseHeight: 8,
            });

            expect(fromInfo.numLevels).toBe(4);
            expect(omitted.numLevels).toBe(0);
        });

        it("copies numLevels when data is another Ktx2TextureImpl", () => {
            const native = createMockKtxTexture();
            const original = createTexture(native, headerWithLevels(6), "cat.ktx2");
            const copyNative = createMockKtxTexture({baseWidth: 32, baseHeight: 16});
            native.createCopy.mockReturnValue(copyNative);

            const copy = original.createCopy();

            expect(copy).toBeInstanceOf(Ktx2TextureImpl);
            expect(copy.numLevels).toBe(6);
            expect(copy.filePath).toBe("cat.ktx2");
            expect(copy.baseWidth).toBe(32);
            expect(copy.baseHeight).toBe(16);
            expect(native.createCopy).toHaveBeenCalledOnce();
        });

        it("leaves filePath unset when none is provided", () => {
            const texture = createTexture();
            expect(texture.filePath).toBeUndefined();
        });
    });

    describe("getImage", () => {
        it("forwards level, layer, and faceSlice, including the defaults", () => {
            const native = createMockKtxTexture({needsTranscoding: false});
            const texture = createTexture(native);
            const image = new Uint8Array([4, 5]);
            native.getImage.mockReturnValue(image);

            expect(texture.getImage()).toBe(image);
            expect(native.getImage).toHaveBeenCalledWith(0, 0, 0);

            texture.getImage(2, 1, 3);
            expect(native.getImage).toHaveBeenLastCalledWith(2, 1, 3);
        });

        it("throws instead of calling libktx when the texture still needs transcoding", () => {
            const native = createMockKtxTexture({needsTranscoding: true});
            const texture = createTexture(native);

            expect(() => texture.getImage()).toThrow(/Call transcodeBasis first/);
            expect(native.getImage).not.toHaveBeenCalled();
        });

        it("throws when libktx returns no image", () => {
            const native = createMockKtxTexture({needsTranscoding: false});
            native.getImage.mockReturnValue(null);
            const texture = createTexture(native);

            expect(() => texture.getImage(30, 0, 0)).toThrow(/no image for level 30, layer 0, faceSlice 0/);
        });
    });

    describe("transcodeBasis", () => {
        const formats: Array<[KtxTranscodeFormat, string]> = [
            [KtxTranscodeFormat.BC7_RGBA, "bc7"],
            [KtxTranscodeFormat.ASTC_4x4_RGBA, "astc"],
            [KtxTranscodeFormat.BC3_RGBA, "bc3"],
            [KtxTranscodeFormat.ETC2_RGBA, "etc2"],
            [KtxTranscodeFormat.RGBA32, "rgba32"],
            [KtxTranscodeFormat.BC4_R, "bc4"],
            [KtxTranscodeFormat.BC5_RG, "bc5"],
            [KtxTranscodeFormat.ETC2_EAC_R11, "eac-r11"],
            [KtxTranscodeFormat.ETC2_EAC_RG11, "eac-rg11"],
            [KtxTranscodeFormat.RGB565, "rgb565"],
            [KtxTranscodeFormat.BGR565, "bgr565"],
            [KtxTranscodeFormat.RGBA4444, "rgba4444"],
        ];

        it.each(formats)("maps %s onto the libktx transcode target", (format, target) => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            const code = texture.transcodeBasis(format, KtxTranscodeFlags.None);

            expect(code).toBe(KtxErrorCode.Success);
            expect(native.transcodeBasis).toHaveBeenCalledWith(target, 0);
        });

        it("passes the alpha-to-opaque flag to libktx as a number", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.transcodeBasis(
                KtxTranscodeFormat.BC7_RGBA,
                KtxTranscodeFlags.TranscodeAlphaDataToOpaqueFormats,
            );

            expect(native.transcodeBasis).toHaveBeenCalledWith("bc7", 4);
        });

        it("passes HighQuality and combined flags", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.transcodeBasis(KtxTranscodeFormat.BC3_RGBA, KtxTranscodeFlags.HighQuality);
            texture.transcodeBasis(
                KtxTranscodeFormat.BC3_RGBA,
                KtxTranscodeFlags.HighQuality | KtxTranscodeFlags.TranscodeAlphaDataToOpaqueFormats,
            );

            expect(native.transcodeBasis).toHaveBeenNthCalledWith(1, "bc3", 32);
            expect(native.transcodeBasis).toHaveBeenNthCalledWith(2, "bc3", 36);
        });

        it("returns InvalidValue for flag bits libktx does not define", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.transcodeBasis(KtxTranscodeFormat.BC3_RGBA, 1 as KtxTranscodeFlags))
                .toBe(KtxErrorCode.InvalidValue);
            expect(error).toHaveBeenCalledWith("Unsupported transcodeFlags bits: 0x1");
            expect(native.transcodeBasis).not.toHaveBeenCalled();
            error.mockRestore();
        });

        it("returns InvalidOperation when libktx reports error 10", () => {
            const native = createMockKtxTexture({
                transcodeBasis: vi.fn(() => ({value: 10})),
            });
            const texture = createTexture(native);

            expect(texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None))
                .toBe(KtxErrorCode.InvalidOperation);
        });

        it("maps every known libktx error code to KtxErrorCode", () => {
            for (const value of [1, 11, 13, 14, 17, 20]) {
                const native = createMockKtxTexture({
                    transcodeBasis: vi.fn(() => ({value})),
                });
                const texture = createTexture(native);

                expect(texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None)).toBe(value);
            }
        });

        it("accepts a plain number as the libktx error code", () => {
            const native = createMockKtxTexture({
                transcodeBasis: vi.fn(() => 14),
            });
            const texture = createTexture(native);

            expect(texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None))
                .toBe(KtxErrorCode.TranscodeFailed);
        });

        it("returns InvalidOperation for an unknown libktx error code", () => {
            const native = createMockKtxTexture({
                transcodeBasis: vi.fn(() => ({value: 99})),
            });
            const texture = createTexture(native);
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None))
                .toBe(KtxErrorCode.InvalidOperation);
            expect(error).toHaveBeenCalledWith("libktx returned an unknown error code: 99");
            error.mockRestore();
        });

        it("returns UnsupportedFeature for a transcode format this wrapper does not map", () => {
            const texture = createTexture();
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.transcodeBasis(
                KtxTranscodeFormat.PVRTC1_4_RGB,
                KtxTranscodeFlags.None,
            )).toBe(KtxErrorCode.UnsupportedFeature);
            expect(error).toHaveBeenCalledWith("Unsupported transcodeFormat: PVRTC1_4_RGB");
            error.mockRestore();
        });
    });

    describe("compressBasis", () => {
        it("passes threadCount when it is greater than 1", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressBasis({uastc: true, threadCount: 4});

            const params = native.compressBasisEx.mock.calls[0][0] as BasisParams;
            expect(params.threadCount).toBe(4);
        });

        it("leaves threadCount unset for 1 or when omitted", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressBasis({uastc: true, threadCount: 1});
            texture.compressBasis({uastc: true});

            for (const call of native.compressBasisEx.mock.calls) {
                expect((call[0] as BasisParams).threadCount).toBeUndefined();
            }
        });

        it("returns the mapped error and frees the libktx basisParams", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            const code = texture.compressBasis({});

            expect(code).toBe(KtxErrorCode.Success);
            const params = native.compressBasisEx.mock.calls[0][0] as BasisParams;
            expect(params).toBeInstanceOf(BasisParams);
            expect(params.deleted).toBe(true);
        });

        it("passes uastcFlags as the UASTC level and defaults to LevelDefault", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressBasis({uastc: true});
            texture.compressBasis({uastc: true, uastcFlags: KtxUastcFlags.LevelVerySlow | KtxUastcFlags.FavorBc7Error});

            const calls = native.compressBasisEx.mock.calls.map(call => call[0] as BasisParams);
            expect(calls[0].uastcFlags).toBe(KtxUastcFlags.LevelDefault);
            expect(calls[1].uastcFlags).toBe(20);
        });

        it("passes uastcFlags as a plain number", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native, headerWithLevels(1));

            texture.compressBasis({uastc: true, uastcFlags: KtxUastcFlags.LevelSlower});

            const params = native.compressBasisEx.mock.calls[0][0] as BasisParams;
            expect(params.uastcFlags).toBe(KtxUastcFlags.LevelSlower);
        });

        it("passes normalMap and inputSwizzle for both codecs", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressBasis({normalMap: true, inputSwizzle: ["r", "r", "r", "g"]});
            texture.compressBasis({uastc: true, normalMap: false, inputSwizzle: ["b", "g", "r", "1"]});

            const calls = native.compressBasisEx.mock.calls.map(call => call[0] as BasisParams);
            expect(calls[0].normalMap).toBe(true);
            expect(calls[0].inputSwizzle).toBe("rrrg");
            expect(calls[1].normalMap).toBe(false);
            expect(calls[1].inputSwizzle).toBe("bgr1");
        });

        it("leaves normalMap and inputSwizzle unset when omitted", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressBasis({});

            const params = native.compressBasisEx.mock.calls[0][0] as BasisParams;
            expect(params.normalMap).toBeUndefined();
            expect(params.inputSwizzle).toBeUndefined();
        });

        it("returns InvalidValue for an invalid inputSwizzle before calling libktx", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.compressBasis({inputSwizzle: ["r", "g", "x", "a"]})).toBe(KtxErrorCode.InvalidValue);
            expect(texture.compressBasis({inputSwizzle: ["r", "g", "b"]})).toBe(KtxErrorCode.InvalidValue);
            expect(error).toHaveBeenCalledWith(expect.stringMatching(/Invalid inputSwizzle/));
            expect(native.compressBasisEx).not.toHaveBeenCalled();
            error.mockRestore();
        });

        it("fills UASTC params from KtxBasisParams", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);
            const basisParams: KtxBasisParams = {
                verbose: true,
                uastc: true,
                compressionLevel: 4,
                qualityLevel: 50,
                uastcRDO: true,
                uastcRDOQualityScalar: 2.5,
            };

            texture.compressBasis(basisParams);

            const params = native.compressBasisEx.mock.calls[0][0] as BasisParams;
            expect(params.verbose).toBe(true);
            expect(params.uastc).toBe(true);
            // ETC1S-only settings are not passed for UASTC.
            expect(params.compressionLevel).toBeUndefined();
            expect(params.qualityLevel).toBeUndefined();
            expect(params.uastcRDO).toBe(true);
            expect(params.uastcRDOQualityScalar).toBe(2.5);
        });

        it("uses ETC1S defaults when uastc is not set", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressBasis({});

            const params = native.compressBasisEx.mock.calls[0][0] as BasisParams;
            expect(params.verbose).toBe(false);
            expect(params.uastc).toBe(false);
            expect(params.qualityLevel).toBe(128);
            expect(params.compressionLevel).toBe(2);
        });

        it("passes ETC1S qualityLevel and compressionLevel", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressBasis({qualityLevel: 200, compressionLevel: 0});

            const params = native.compressBasisEx.mock.calls[0][0] as BasisParams;
            expect(params.uastc).toBe(false);
            expect(params.qualityLevel).toBe(200);
            expect(params.compressionLevel).toBe(0);
            expect(params.uastcFlags).toBeUndefined();
        });
    });

    describe("compressAstc", () => {
        it("uses 4x4, Default mode and Medium quality when params are omitted", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            expect(texture.compressAstc()).toBe(KtxErrorCode.Success);

            const params = native.compressAstcEx.mock.calls[0][0] as AstcParams;
            expect(params.blockDimension).toBe(ASTC_ENUMS.AstcBlockDimension.D4x4);
            expect(params.mode).toBe(ASTC_ENUMS.AstcEncoderMode.Default);
            expect(params.qualityLevel).toBe(ASTC_ENUMS.AstcQualityLevel.Medium);
            expect(params.verbose).toBe(false);
            expect(params.threadCount).toBeUndefined();
            expect(params.normalMap).toBeUndefined();
            expect(params.inputSwizzle).toBeUndefined();
        });

        it("maps every field onto the libktx astcParams enum members", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.compressAstc({
                blockDimension: KtxAstcBlockDimension.D6x6,
                mode: KtxAstcEncoderMode.Ldr,
                qualityLevel: KtxAstcQualityLevel.Exhaustive,
                normalMap: true,
                threadCount: 4,
                inputSwizzle: ["r", "r", "r", "g"],
                verbose: true,
            });

            const params = native.compressAstcEx.mock.calls[0][0] as AstcParams;
            expect(params.blockDimension).toBe(ASTC_ENUMS.AstcBlockDimension.D6x6);
            expect(params.mode).toBe(ASTC_ENUMS.AstcEncoderMode.Ldr);
            expect(params.qualityLevel).toBe(ASTC_ENUMS.AstcQualityLevel.Exhaustive);
            expect(params.normalMap).toBe(true);
            expect(params.threadCount).toBe(4);
            expect(params.inputSwizzle).toBe("rrrg");
            expect(params.verbose).toBe(true);
        });

        it.each(Object.values(KtxAstcQualityLevel))("maps quality %s by name", (quality) => {
            const native = createMockKtxTexture();
            createTexture(native).compressAstc({qualityLevel: quality});
            const params = native.compressAstcEx.mock.calls[0][0] as AstcParams;
            expect(params.qualityLevel).toBe(ASTC_ENUMS.AstcQualityLevel[quality[0] + quality.slice(1).toLowerCase()]);
        });

        it("leaves threadCount unset for 1", () => {
            const native = createMockKtxTexture();
            createTexture(native).compressAstc({threadCount: 1});
            expect((native.compressAstcEx.mock.calls[0][0] as AstcParams).threadCount).toBeUndefined();
        });

        it("returns the mapped error and frees the libktx astcParams", () => {
            const native = createMockKtxTexture({compressAstcEx: vi.fn(() => ({value: 10}))});
            const texture = createTexture(native);

            expect(texture.compressAstc()).toBe(KtxErrorCode.InvalidOperation);
            const params = native.compressAstcEx.mock.calls[0][0] as AstcParams;
            expect(params).toBeInstanceOf(AstcParams);
            expect(params.deleted).toBe(true);
        });

        it("frees the astcParams when libktx throws", () => {
            const native = createMockKtxTexture({compressAstcEx: vi.fn(() => { throw new Error("boom"); })});
            expect(() => createTexture(native).compressAstc()).toThrow("boom");
            expect(AstcParams.lastCreated?.deleted).toBe(true);
        });

        it("returns InvalidValue for invalid params before calling libktx", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.compressAstc({inputSwizzle: ["r", "g", "x", "a"]})).toBe(KtxErrorCode.InvalidValue);
            expect(texture.compressAstc({blockDimension: 99 as KtxAstcBlockDimension})).toBe(KtxErrorCode.InvalidValue);
            expect(texture.compressAstc({mode: 7 as KtxAstcEncoderMode})).toBe(KtxErrorCode.InvalidValue);
            expect(texture.compressAstc({qualityLevel: "BEST" as KtxAstcQualityLevel})).toBe(KtxErrorCode.InvalidValue);
            expect(error).toHaveBeenCalled();
            expect(native.compressAstcEx).not.toHaveBeenCalled();
            error.mockRestore();
        });

        it("reflects the new ASTC data through the live getters", () => {
            const native = createMockKtxTexture({needsTranscoding: false});
            native.compressAstcEx = vi.fn(() => {
                native.vkFormat = VkFormat.ASTC_6X6_SRGB_BLOCK;
                native.dataSize = 1936;
                return {value: 0};
            });
            const texture = createTexture(native);

            texture.compressAstc({blockDimension: KtxAstcBlockDimension.D6x6});

            expect(texture.vkFormat).toBe(VkFormat.ASTC_6X6_SRGB_BLOCK);
            expect(texture.dataSize).toBe(1936);
        });
    });

    describe("glUpload", () => {
        const gl = {} as WebGL2RenderingContext;

        afterEach(() => {
            Ktx2TextureImpl.glContext = undefined;
        });

        it("returns the WebGL texture, target and error 0 from the WASM glUpload", () => {
            Ktx2TextureImpl.glContext = gl;
            const native = createMockKtxTexture({needsTranscoding: false});
            const texture = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1));

            expect(texture.glUpload()).toEqual({error: 0, object: GL_TEXTURE, target: 0x0DE1, ktxError: KtxErrorCode.Success});
            expect(native.glUpload).toHaveBeenCalledOnce();
        });

        it("returns the GL error and no object when the WASM glUpload fails", () => {
            Ktx2TextureImpl.glContext = gl;
            const native = createMockKtxTexture({needsTranscoding: false});
            native.glUpload.mockReturnValue({error: 0x0500, object: null, target: 0, ktxError: {value: 12}});
            const texture = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1));

            const result = texture.glUpload();
            expect(result.error).toBe(0x0500);
            expect(result.ktxError).toBe(KtxErrorCode.NotFound);
            expect(result.object).toBeUndefined();
            expect(result.target).toBe(0);
        });

        it("throws when no WebGL context was set", () => {
            const native = createMockKtxTexture({needsTranscoding: false});
            const texture = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1));
            expect(() => texture.glUpload()).toThrow(/no WebGL context.*preinitializedWebGLContext/);
            expect(native.glUpload).not.toHaveBeenCalled();
        });

        it("throws while the texture still needs transcoding", () => {
            Ktx2TextureImpl.glContext = gl;
            const native = createMockKtxTexture({needsTranscoding: true});
            const texture = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1));

            expect(() => texture.glUpload()).toThrow(/transcodeBasis first/);
            expect(native.glUpload).not.toHaveBeenCalled();
        });
    });

    describe("gpuUpload", () => {
        const device = () => ({
            features: new Set<string>(),
            createTexture: vi.fn(() => ({})),
            queue: {writeTexture: vi.fn()},
        });

        afterEach(() => {
            Ktx2TextureImpl.gpuDevice = undefined;
        });

        it("returns the GPUTexture, target and error 0 from the WASM wgpuUpload", () => {
            const gpu = device();
            Ktx2TextureImpl.gpuDevice = gpu as unknown as GPUDevice;
            const native = createMockKtxTexture({needsTranscoding: false, baseWidth: 4, baseHeight: 4});
            const result = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1)).gpuUpload({textureUsage: 0x04});

            expect(native.wgpuUpload).toHaveBeenCalledWith(gpu, 0x04);
            expect(result).toEqual({error: 0, object: GPU_TEXTURE, target: "2d", ktxError: KtxErrorCode.Success});
        });

        it("passes usage 0 when no textureUsage is given", () => {
            const gpu = device();
            Ktx2TextureImpl.gpuDevice = gpu as unknown as GPUDevice;
            const native = createMockKtxTexture({needsTranscoding: false});
            new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1)).gpuUpload();

            expect(native.wgpuUpload).toHaveBeenCalledWith(gpu, 0);
        });

        it("reports the targets returned by the WASM wgpuUpload", () => {
            Ktx2TextureImpl.gpuDevice = device() as unknown as GPUDevice;
            for (const target of ["1d", "2d", "2d-array", "3d", "cube", "cube-array"]) {
                const native = createMockKtxTexture({needsTranscoding: false});
                native.wgpuUpload.mockReturnValue({error: 0, object: GPU_TEXTURE, target, ktxError: {value: 0}});
                expect(new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1)).gpuUpload().target).toBe(target);
            }
        });

        it("returns the KtxErrorCode and no object when the WASM wgpuUpload fails", () => {
            Ktx2TextureImpl.gpuDevice = device() as unknown as GPUDevice;
            const native = createMockKtxTexture({needsTranscoding: false});
            native.wgpuUpload.mockReturnValue({error: 16, object: null, target: "2d", ktxError: {value: 16}});
            const texture = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1));

            const result = texture.gpuUpload();
            expect(result.error).toBe(16);
            expect(result.ktxError).toBe(KtxErrorCode.UnsupportedTextureType);
            expect(result.object).toBeUndefined();
            expect(result.target).toBe("2d");
        });

        it("throws when no GPUDevice was set", () => {
            const native = createMockKtxTexture({needsTranscoding: false});
            const texture = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1));
            expect(() => texture.gpuUpload()).toThrow(/no GPUDevice.*preinitializedGPUDevice/);
            expect(native.wgpuUpload).not.toHaveBeenCalled();
        });

        it("throws while the texture still needs transcoding", () => {
            Ktx2TextureImpl.gpuDevice = device() as unknown as GPUDevice;
            const native = createMockKtxTexture({needsTranscoding: true});
            const texture = new Ktx2TextureImpl(createMockKtxLib(), native, headerWithLevels(1));
            expect(() => texture.gpuUpload()).toThrow(/transcodeBasis first/);
            expect(native.wgpuUpload).not.toHaveBeenCalled();
        });
    });

    describe("convertCompact", () => {
        it("returns InvalidValue for an unsupported compact format", () => {
            const native = createMockKtxTexture({needsTranscoding: false});
            const texture = createTexture(native);
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.convertCompact({vkFormat: VkFormat.B4G4R4A4_UNORM_PACK16})).toBe(KtxErrorCode.InvalidValue);
            expect(error).toHaveBeenCalledWith(expect.stringMatching(/unsupported VkFormat/));
            error.mockRestore();
        });

        it("returns InvalidOperation while the texture still needs transcoding", () => {
            const texture = createTexture(createMockKtxTexture({needsTranscoding: true}));
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.InvalidOperation);
            expect(error).toHaveBeenCalledWith(expect.stringMatching(/transcodeBasis first/));
            error.mockRestore();
        });

        it("returns InvalidOperation when the source is not RGBA8", () => {
            const texture = createTexture(createMockKtxTexture({
                needsTranscoding: false,
                vkFormat: VkFormat.BC7_UNORM_BLOCK,
            }));
            const error = vi.spyOn(console, "error").mockImplementation(() => {});

            expect(texture.convertCompact({vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16})).toBe(KtxErrorCode.InvalidOperation);
            expect(error).toHaveBeenCalledWith(expect.stringMatching(/must be RGBA8/));
            error.mockRestore();
        });
    });

    describe("decodeAstc", () => {
        it("returns the mapped libktx error code", () => {
            const native = createMockKtxTexture();
            expect(createTexture(native).decodeAstc()).toBe(KtxErrorCode.Success);
            expect(native.decodeAstc).toHaveBeenCalledOnce();
        });
    });

    describe("memory and compression helpers", () => {
        it("maps setImageFromMemory, deflate, and writeToMemory onto the native texture", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);
            const pixels = new Uint8Array([7, 8]);

            expect(texture.setImageFromMemory(1, 0, 2, pixels)).toBe(KtxErrorCode.Success);
            expect(native.setImageFromMemory).toHaveBeenCalledWith(1, 0, 2, pixels);
            expect(texture.deflateZlib(6)).toBe(KtxErrorCode.Success);
            expect(native.deflateZlib).toHaveBeenCalledWith(6);
            expect(texture.deflateZstd(3)).toBe(KtxErrorCode.Success);
            expect(native.deflateZstd).toHaveBeenCalledWith(3);
            expect(texture.writeToMemory()).toEqual(new Uint8Array([9]));
        });

        it("deletes the native texture", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);

            texture.delete();

            expect(native.delete).toHaveBeenCalledOnce();
        });
    });

    describe("baseDepth and typeSize", () => {
        it("reads baseDepth and typeSize from the KTX2 header at bytes 28 and 16", () => {
            const header = headerWithLevels(1);
            const view = new DataView(header.buffer);
            view.setUint32(16, 2, true);
            view.setUint32(28, 4, true);
            const texture = createTexture(createMockKtxTexture(), header);

            expect(texture.typeSize).toBe(2);
            expect(texture.baseDepth).toBe(4);
        });

        it("reads baseDepth and typeSize from an offset view", () => {
            const header = headerWithLevels(1);
            const view = new DataView(header.buffer);
            view.setUint32(16, 4, true);
            view.setUint32(28, 8, true);
            const padded = new Uint8Array(header.byteLength + 8);
            padded.set(header, 8);

            const texture = createTexture(createMockKtxTexture(), padded.subarray(8));
            expect(texture.typeSize).toBe(4);
            expect(texture.baseDepth).toBe(8);
        });

        it("reports baseDepth 0 and typeSize 1 for created textures", () => {
            const texture = createTexture(createMockKtxTexture(), {baseWidth: 4, baseHeight: 4});

            expect(texture.baseDepth).toBe(0);
            expect(texture.typeSize).toBe(1);
        });

        it("copies baseDepth and typeSize in createCopy", () => {
            const header = headerWithLevels(1);
            const view = new DataView(header.buffer);
            view.setUint32(16, 2, true);
            view.setUint32(28, 4, true);
            const native = createMockKtxTexture({createCopy: vi.fn(() => createMockKtxTexture())});
            const source = createTexture(native, header);

            const copy = source.createCopy();
            expect(copy.baseDepth).toBe(4);
            expect(copy.typeSize).toBe(2);
        });
    });

    describe("isCubemap and numFaces", () => {
        it("reads numFaces from the KTX2 header at byte 36 and treats 6 faces as a cubemap", () => {
            const cube = headerWithLevels(1);
            new DataView(cube.buffer).setUint32(36, 6, true);
            const cubeTexture = createTexture(createMockKtxTexture(), cube);
            expect(cubeTexture.numFaces).toBe(6);
            expect(cubeTexture.isCubemap).toBe(true);

            const flat = headerWithLevels(1);
            new DataView(flat.buffer).setUint32(36, 1, true);
            const flatTexture = createTexture(createMockKtxTexture(), flat);
            expect(flatTexture.numFaces).toBe(1);
            expect(flatTexture.isCubemap).toBe(false);
        });

        it("takes numFaces and isCubemap from the create info", () => {
            const cube = createTexture(createMockKtxTexture(), {baseWidth: 4, baseHeight: 4, numFaces: 6, isCubemap: true});
            expect(cube.numFaces).toBe(6);
            expect(cube.isCubemap).toBe(true);

            const flat = createTexture(createMockKtxTexture(), {baseWidth: 4, baseHeight: 4});
            expect(flat.numFaces).toBe(1);
            expect(flat.isCubemap).toBe(false);
        });

        it("copies numFaces and isCubemap in createCopy", () => {
            const cube = headerWithLevels(1);
            new DataView(cube.buffer).setUint32(36, 6, true);
            const native = createMockKtxTexture({createCopy: vi.fn(() => createMockKtxTexture())});
            const copy = createTexture(native, cube).createCopy();

            expect(copy.numFaces).toBe(6);
            expect(copy.isCubemap).toBe(true);
        });
    });

    describe("key-value metadata", () => {
        it("exposes the KTX2 metadata keys as static constants", () => {
            expect(Ktx2TextureImpl.ANIMDATA_KEY).toBe("KTXanimData");
            expect(Ktx2TextureImpl.ORIENTATION_KEY).toBe("KTXorientation");
            expect(Ktx2TextureImpl.SWIZZLE_KEY).toBe("KTXswizzle");
            expect(Ktx2TextureImpl.WRITER_KEY).toBe("KTXwriter");
            expect(Ktx2TextureImpl.WRITER_SCPARAMS_KEY).toBe("KTXwriterScParams");
        });

        it("forwards addKVPairString, addKVPairByte, and deleteKVPair to libktx", () => {
            const native = createMockKtxTexture();
            const texture = createTexture(native);
            const bytes = new Uint8Array([1, 2, 3]);

            expect(texture.addKVPairString("KTXorientation", "rd")).toBe(KtxErrorCode.Success);
            expect(native.addKVPairString).toHaveBeenCalledWith("KTXorientation", "rd");
            expect(texture.addKVPairByte("KTXanimData", bytes)).toBe(KtxErrorCode.Success);
            expect(native.addKVPair).toHaveBeenCalledWith("KTXanimData", bytes);

            texture.deleteKVPair("KTXorientation");
            expect(native.deleteKVPair).toHaveBeenCalledWith("KTXorientation");
        });

        it("returns the mapped libktx error from addKVPairString and addKVPairByte", () => {
            const native = createMockKtxTexture({
                addKVPairString: vi.fn(() => ({value: 11})),
                addKVPair: vi.fn(() => 11),
            });
            const texture = createTexture(native);

            expect(texture.addKVPairString("", "x")).toBe(KtxErrorCode.InvalidValue);
            expect(texture.addKVPairByte("", new Uint8Array([1]))).toBe(KtxErrorCode.InvalidValue);
        });

        it("findKeyValue decodes UTF-8 and strips the trailing NUL", () => {
            const values: Record<string, Uint8Array> = {
                KTXorientation: new TextEncoder().encode("rd\0"),
                unicode: new TextEncoder().encode("riš\0"),
                noNul: new TextEncoder().encode("plain"),
            };
            const native = createMockKtxTexture({findValue: vi.fn((key: string) => values[key] ?? null)});
            const texture = createTexture(native);

            expect(texture.findKeyValue("KTXorientation")).toBe("rd");
            expect(texture.findKeyValue("unicode")).toBe("riš");
            expect(texture.findKeyValue("noNul")).toBe("plain");
            expect(native.findValue).toHaveBeenCalledWith("KTXorientation");
        });

        it("findKeyValue returns undefined when libktx returns null", () => {
            const native = createMockKtxTexture({findValue: vi.fn(() => null)});
            expect(createTexture(native).findKeyValue("missing")).toBeUndefined();
        });
    });

    describe("getLevelSize", () => {
        const levels = [
            {byteOffset: 300n, byteLength: 64n, uncompressedByteLength: 128n},
            {byteOffset: 260n, byteLength: 16n, uncompressedByteLength: 32n},
        ];

        it("returns the uncompressedByteLength of the level from the level index", () => {
            const texture = createTexture(createMockKtxTexture(), headerWithLevelIndices(levels));

            expect(texture.getLevelSize(0)).toBe(128);
            expect(texture.getLevelSize(1)).toBe(32);
        });

        it("keeps the load-time level index in createCopy", () => {
            const native = createMockKtxTexture({createCopy: vi.fn(() => createMockKtxTexture())});
            const copy = createTexture(native, headerWithLevelIndices(levels)).createCopy();

            expect(copy.getLevelSize(0)).toBe(128);
            expect(copy.getLevelSize(1)).toBe(32);
        });
    });

    describe("kvData", () => {
        it("reads the key/value data block pointed to by kvdByteOffset and kvdByteLength", () => {
            const header = headerWithKvData(headerWithLevels(1), [
                ["KTXorientation", "rd"],
                ["KTXwriter", "ris-ktx2-ts"],
            ]);
            const texture = createTexture(createMockKtxTexture(), header);

            expect(texture.kvData).toEqual({KTXorientation: "rd", KTXwriter: "ris-ktx2-ts"});
        });

        it("reads kvData from an offset view", () => {
            const header = headerWithKvData(headerWithLevels(2), [["KTXorientation", "rd"]]);
            const padded = new Uint8Array(header.byteLength + 8);
            padded.set(header, 8);

            expect(createTexture(createMockKtxTexture(), padded.subarray(8)).kvData).toEqual({KTXorientation: "rd"});
        });

        it("updates live on addKVPairString, addKVPairByte, and deleteKVPair", () => {
            const header = headerWithKvData(headerWithLevels(1), [["KTXorientation", "rd"]]);
            const texture = createTexture(createMockKtxTexture(), header);

            texture.addKVPairString("KTXwriter", "ris-ktx2-ts");
            texture.addKVPairByte("MyApp.note", new TextEncoder().encode("hi\0"));
            texture.deleteKVPair("KTXorientation");

            expect(texture.kvData).toEqual({KTXwriter: "ris-ktx2-ts", "MyApp.note": "hi"});
        });

        it("is empty for created textures and for loaded files without key/value data", () => {
            expect(createTexture(createMockKtxTexture(), {baseWidth: 4, baseHeight: 4}).kvData).toEqual({});
            expect(createTexture(createMockKtxTexture(), headerWithLevels(1)).kvData).toEqual({});
        });

        it("copies kvData in createCopy", () => {
            const header = headerWithKvData(headerWithLevels(1), [["KTXorientation", "rd"]]);
            const native = createMockKtxTexture({createCopy: vi.fn(() => createMockKtxTexture())});
            const copy = createTexture(native, header).createCopy();

            expect(copy.kvData).toEqual({KTXorientation: "rd"});
        });
    });

    describe("libktx-shaped accessors", () => {
        const levels = [
            {byteOffset: 300n, byteLength: 64n, uncompressedByteLength: 64n},
            {byteOffset: 260n, byteLength: 16n, uncompressedByteLength: 16n},
            {byteOffset: 240n, byteLength: 4n, uncompressedByteLength: 4n},
        ];

        it("exposes the raw DFD words, starting with dfdTotalSize", () => {
            const header = headerWithDfd(headerWithLevelIndices(levels), [
                {vendorID: 0, descriptorType: 0, versionNumber: 2, descriptorBlockSize: 8},
            ]);
            const texture = createTexture(createMockKtxTexture(), header);

            expect(Array.from(texture.dfd)).toEqual([12, 0, 2 | (8 << 16)]);
        });

        it("reads the raw DFD from an offset view, as a copy, and is empty when there is no DFD", () => {
            const header = headerWithDfd(headerWithLevelIndices(levels), [
                {vendorID: 0, descriptorType: 0, versionNumber: 2, descriptorBlockSize: 8},
            ]);
            const padded = new Uint8Array(header.byteLength + 8);
            padded.set(header, 8);
            const texture = createTexture(createMockKtxTexture(), padded.subarray(8));
            expect(Array.from(texture.dfd)).toEqual([12, 0, 2 | (8 << 16)]);

            padded.fill(0, 8);
            expect(Array.from(texture.dfd)).toEqual([12, 0, 2 | (8 << 16)]);
            expect(createTexture(createMockKtxTexture(), headerWithLevelIndices(levels)).dfd).toHaveLength(0);
        });

        it("exposes the level index with file offsets", () => {
            const texture = createTexture(createMockKtxTexture(), headerWithLevelIndices(levels));
            expect(texture.levelIndex).toEqual(levels);
        });

        it("copies the supercompression global data from sgdByteOffset and sgdByteLength", () => {
            const header = new Uint8Array(200);
            header.set(headerWithLevelIndices(levels));
            const view = new DataView(header.buffer);
            view.setBigUint64(64, 160n, true);
            view.setBigUint64(72, 3n, true);
            header.set([7, 8, 9], 160);
            const texture = createTexture(createMockKtxTexture(), header);

            expect(Array.from(texture.supercompressionGlobalData)).toEqual([7, 8, 9]);
            header[160] = 0;
            expect(texture.supercompressionGlobalData[0]).toBe(7);
            expect(createTexture(createMockKtxTexture(), headerWithLevelIndices(levels)).supercompressionGlobalData).toHaveLength(0);
        });

        it("keeps dfd, levelIndex, and supercompressionGlobalData in createCopy and leaves them empty for created textures", () => {
            const header = headerWithDfd(headerWithLevelIndices(levels), [
                {vendorID: 0, descriptorType: 0, versionNumber: 2, descriptorBlockSize: 8},
            ]);
            const native = createMockKtxTexture({createCopy: vi.fn(() => createMockKtxTexture())});
            const source = createTexture(native, header);
            const copy = source.createCopy();
            expect(copy.dfd).toEqual(source.dfd);
            expect(copy.levelIndex).toEqual(levels);
            expect(copy.supercompressionGlobalData).toEqual(source.supercompressionGlobalData);

            const created = createTexture(createMockKtxTexture(), {baseWidth: 4, baseHeight: 4} as KtxTextureCreateInfo);
            expect(created.dfd).toHaveLength(0);
            expect(created.levelIndex).toEqual([]);
            expect(created.supercompressionGlobalData).toHaveLength(0);
        });

        it("getImageOffset is relative to the smallest level, like ktxTexture2_GetImageOffset", () => {
            const texture = createTexture(createMockKtxTexture(), headerWithLevelIndices(levels));
            expect(texture.getImageOffset(2, 0, 0)).toBe(0);
            expect(texture.getImageOffset(1, 0, 0)).toBe(20);
            expect(texture.getImageOffset(0, 0, 0)).toBe(60);
        });

        it("getImageOffset steps by layer, then face or depth slice", () => {
            const level = [{byteOffset: 240n, byteLength: 1536n, uncompressedByteLength: 1536n}];

            const cube = headerWithLevelIndices(level);
            new DataView(cube.buffer).setUint32(36, 6, true);
            expect(createTexture(createMockKtxTexture(), cube).getImageOffset(0, 0, 2)).toBe(512);

            const array = headerWithLevelIndices(level);
            new DataView(array.buffer).setUint32(32, 3, true);
            expect(createTexture(createMockKtxTexture(), array).getImageOffset(0, 2, 0)).toBe(1024);

            const cubeArray = headerWithLevelIndices(level);
            new DataView(cubeArray.buffer).setUint32(32, 2, true);
            new DataView(cubeArray.buffer).setUint32(36, 6, true);
            expect(createTexture(createMockKtxTexture(), cubeArray).getImageOffset(0, 1, 1)).toBe(768 + 128);

            // 3D, depth 4 at level 0 and 2 at level 1.
            const volume = headerWithLevelIndices([
                {byteOffset: 240n, byteLength: 1024n, uncompressedByteLength: 1024n},
                {byteOffset: 200n, byteLength: 32n, uncompressedByteLength: 32n},
            ]);
            new DataView(volume.buffer).setUint32(28, 4, true);
            const texture = createTexture(createMockKtxTexture(), volume);
            expect(texture.getImageOffset(0, 0, 3)).toBe(40 + 768);
            expect(texture.getImageOffset(1, 0, 1)).toBe(16);
        });

        it("getImageOffset throws for supercompressed data", () => {
            const header = headerWithLevelIndices(levels);
            new DataView(header.buffer).setUint32(44, 2, true);
            expect(() => createTexture(createMockKtxTexture(), header).getImageOffset(0, 0, 0)).toThrow(/supercompressed/);
        });

        it("findKeyValueBytes returns a copy of the raw value, NUL included", () => {
            const value = new Uint8Array([0x72, 0x64, 0]);
            const native = createMockKtxTexture({findValue: vi.fn((key: string) => key === "KTXorientation" ? value : null)});
            const texture = createTexture(native);

            const bytes = texture.findKeyValueBytes("KTXorientation");
            expect(Array.from(bytes!)).toEqual([0x72, 0x64, 0]);
            value[0] = 0;
            expect(bytes![0]).toBe(0x72);
            expect(texture.findKeyValueBytes("missing")).toBeUndefined();
        });
    });
});
