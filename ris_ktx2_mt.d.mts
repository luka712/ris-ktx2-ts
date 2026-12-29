/**
 * TypeScript declarations for the ris_ktx2 WebAssembly ES modules
 * (`ris_ktx2.mjs`, single-threaded, and `ris_ktx2_mt.mjs`, pthreads).
 *
 * Hand-maintained to match the Embind bindings in `wasm/embind.cpp`; update both together.
 * The build copies this file next to the outputs as `ris_ktx2.d.ts` / `ris_ktx2_mt.d.ts`, and as
 * `ris_ktx2.d.mts` / `ris_ktx2_mt.d.mts` so TypeScript finds them for imports of the `.mjs` files.
 *
 * Embind enums are objects with a numeric `value` field, not TypeScript numeric enums:
 * compare them with `===` against the module's enum members, and read `.value` for the number.
 */

/** An Embind enum member object. */
export interface EmbindEnumValue<T extends number = number> {
    readonly value: T;
}

/** Members shared by every Embind class instance (`ClassHandle`). */
export interface EmbindClassHandle {
    isAliasOf(other: EmbindClassHandle): boolean;
    clone(): this;
    /** Releases the C++ object. Using the instance afterwards throws. */
    delete(): void;
    deleteLater(): this;
    isDeleted(): boolean;
}

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/** libktx error codes (`ktx_error_code_e`). */
export interface KtxErrorCodeEnum {
    readonly Success: EmbindEnumValue<0>;
    readonly FileDataError: EmbindEnumValue<1>;
    readonly FileIsPipe: EmbindEnumValue<2>;
    readonly FileOpenFailed: EmbindEnumValue<3>;
    readonly FileOverflow: EmbindEnumValue<4>;
    readonly FileReadError: EmbindEnumValue<5>;
    readonly FileSeekError: EmbindEnumValue<6>;
    readonly FileUnexpectedEof: EmbindEnumValue<7>;
    readonly FileWriteError: EmbindEnumValue<8>;
    readonly GlError: EmbindEnumValue<9>;
    readonly InvalidOperation: EmbindEnumValue<10>;
    readonly InvalidValue: EmbindEnumValue<11>;
    readonly NotFound: EmbindEnumValue<12>;
    readonly OutOfMemory: EmbindEnumValue<13>;
    readonly TranscodeFailed: EmbindEnumValue<14>;
    readonly UnknownFileFormat: EmbindEnumValue<15>;
    readonly UnsupportedTextureType: EmbindEnumValue<16>;
    readonly UnsupportedFeature: EmbindEnumValue<17>;
    readonly LibraryNotLinked: EmbindEnumValue<18>;
    readonly DecompressLengthError: EmbindEnumValue<19>;
    readonly DecompressChecksumError: EmbindEnumValue<20>;
    readonly ErrorMaxEnum: EmbindEnumValue<20>;
}
/** A `KtxErrorCode` member object, as returned by getters and accepted by setters. */
export type KtxErrorCode = KtxErrorCodeEnum[keyof KtxErrorCodeEnum];

/** Flags for `Ktx2Texture.createFromMemory()`. Combine them by OR-ing their `.value`s into a `number`. */
export interface TextureCreateFlagsEnum {
    readonly NoFlags: EmbindEnumValue<0>;
    readonly LoadImageData: EmbindEnumValue<1>;
    readonly RawKvData: EmbindEnumValue<2>;
    readonly SkipKvData: EmbindEnumValue<4>;
    readonly CheckGltfBasisu: EmbindEnumValue<8>;
}
/** A `TextureCreateFlags` member object, as returned by getters and accepted by setters. */
export type TextureCreateFlags = TextureCreateFlagsEnum[keyof TextureCreateFlagsEnum];

/** Storage allocation for `Ktx2Texture.create()`. */
export interface TextureCreateStorageEnum {
    readonly NoStorage: EmbindEnumValue<0>;
    readonly AllocStorage: EmbindEnumValue<1>;
}
/** A `TextureCreateStorage` member object, as returned by getters and accepted by setters. */
export type TextureCreateStorage = TextureCreateStorageEnum[keyof TextureCreateStorageEnum];

/** Basis transcode targets. Names are libktx format names without the `KTX_TTF_` prefix. */
export interface TranscodeFormatEnum {
    readonly ETC1_RGB: EmbindEnumValue<0>;
    readonly ETC2_RGBA: EmbindEnumValue<1>;
    readonly BC1_RGB: EmbindEnumValue<2>;
    readonly BC3_RGBA: EmbindEnumValue<3>;
    readonly BC4_R: EmbindEnumValue<4>;
    readonly BC5_RG: EmbindEnumValue<5>;
    readonly BC7_RGBA: EmbindEnumValue<6>;
    readonly PVRTC1_4_RGB: EmbindEnumValue<8>;
    readonly PVRTC1_4_RGBA: EmbindEnumValue<9>;
    readonly ASTC_4x4_RGBA: EmbindEnumValue<10>;
    readonly RGBA32: EmbindEnumValue<13>;
    readonly RGB565: EmbindEnumValue<14>;
    readonly BGR565: EmbindEnumValue<15>;
    readonly RGBA4444: EmbindEnumValue<16>;
    readonly PVRTC2_4_RGB: EmbindEnumValue<18>;
    readonly PVRTC2_4_RGBA: EmbindEnumValue<19>;
    readonly ETC2_EAC_R11: EmbindEnumValue<20>;
    readonly ETC2_EAC_RG11: EmbindEnumValue<21>;
    readonly ETC: EmbindEnumValue<22>;
    readonly BC1_OR_3: EmbindEnumValue<23>;
    readonly NOSELECTION: EmbindEnumValue<2147483647>;
    readonly BC7_M6_RGB: EmbindEnumValue<6>;
    readonly BC7_M5_RGBA: EmbindEnumValue<6>;
}
/** A `TranscodeFormat` member object, as returned by getters and accepted by setters. */
export type TranscodeFormat = TranscodeFormatEnum[keyof TranscodeFormatEnum];

/** Flags for `Ktx2Texture.transcodeBasis()`. Combine them by OR-ing their `.value`s into a `number`. */
export interface TranscodeFlagsEnum {
    readonly None: EmbindEnumValue<0>;
    readonly PvrtcDecodeToNextPow2: EmbindEnumValue<2>;
    readonly TranscodeAlphaDataToOpaqueFormats: EmbindEnumValue<4>;
    readonly HighQuality: EmbindEnumValue<32>;
}
/** A `TranscodeFlags` member object, as returned by getters and accepted by setters. */
export type TranscodeFlags = TranscodeFlagsEnum[keyof TranscodeFlagsEnum];

/** UASTC encoding flags for `BasisParams.uastcFlags`. Combine them by OR-ing their `.value`s into a `number`. */
export interface UastcFlagsEnum {
    readonly LevelFastest: EmbindEnumValue<0>;
    readonly LevelFaster: EmbindEnumValue<1>;
    readonly LevelDefault: EmbindEnumValue<2>;
    readonly LevelSlower: EmbindEnumValue<3>;
    readonly LevelVerySlow: EmbindEnumValue<4>;
    readonly MaxLevel: EmbindEnumValue<4>;
    readonly LevelMask: EmbindEnumValue<15>;
    readonly FavorUastcError: EmbindEnumValue<8>;
    readonly FavorBc7Error: EmbindEnumValue<16>;
    readonly Etc1FasterHints: EmbindEnumValue<64>;
    readonly Etc1FastestHints: EmbindEnumValue<128>;
    readonly Etc1DisableFlipAndIndividual: EmbindEnumValue<256>;
}
/** A `UastcFlags` member object, as returned by getters and accepted by setters. */
export type UastcFlags = UastcFlagsEnum[keyof UastcFlagsEnum];

/** KTX2 supercompression schemes. */
export interface SupercompressionSchemeEnum {
    readonly None: EmbindEnumValue<0>;
    readonly BasisLz: EmbindEnumValue<1>;
    readonly Zstd: EmbindEnumValue<2>;
    readonly Zlib: EmbindEnumValue<3>;
    readonly BeginRange: EmbindEnumValue<0>;
    readonly EndRange: EmbindEnumValue<3>;
    readonly BeginVendorRange: EmbindEnumValue<65536>;
    readonly EndVendorRange: EmbindEnumValue<131071>;
    readonly BeginReserved: EmbindEnumValue<131072>;
}
/** A `SupercompressionScheme` member object, as returned by getters and accepted by setters. */
export type SupercompressionScheme = SupercompressionSchemeEnum[keyof SupercompressionSchemeEnum];

/** KHR data format color models. */
export interface ColorModelEnum {
    readonly Unspecified: EmbindEnumValue<0>;
    readonly RgbSda: EmbindEnumValue<1>;
    readonly YuvSda: EmbindEnumValue<2>;
    readonly YiqSda: EmbindEnumValue<3>;
    readonly LabSda: EmbindEnumValue<4>;
    readonly Cmyka: EmbindEnumValue<5>;
    readonly Xyzw: EmbindEnumValue<6>;
    readonly HsvaAng: EmbindEnumValue<7>;
    readonly HslaAng: EmbindEnumValue<8>;
    readonly HsvaHex: EmbindEnumValue<9>;
    readonly HslaHex: EmbindEnumValue<10>;
    readonly Ycgcoa: EmbindEnumValue<11>;
    readonly Yccbccrc: EmbindEnumValue<12>;
    readonly Ictcp: EmbindEnumValue<13>;
    readonly CieXyz: EmbindEnumValue<14>;
    readonly CieXyy: EmbindEnumValue<15>;
    readonly Dxt1a: EmbindEnumValue<128>;
    readonly Bc1a: EmbindEnumValue<128>;
    readonly Dxt2: EmbindEnumValue<129>;
    readonly Dxt3: EmbindEnumValue<129>;
    readonly Bc2: EmbindEnumValue<129>;
    readonly Dxt4: EmbindEnumValue<130>;
    readonly Dxt5: EmbindEnumValue<130>;
    readonly Bc3: EmbindEnumValue<130>;
    readonly Ati1n: EmbindEnumValue<131>;
    readonly Dxt5a: EmbindEnumValue<131>;
    readonly Bc4: EmbindEnumValue<131>;
    readonly Ati2nXy: EmbindEnumValue<132>;
    readonly Dxn: EmbindEnumValue<132>;
    readonly Bc5: EmbindEnumValue<132>;
    readonly Bc6h: EmbindEnumValue<133>;
    readonly Bc7: EmbindEnumValue<134>;
    readonly Etc1: EmbindEnumValue<160>;
    readonly Etc2: EmbindEnumValue<161>;
    readonly Astc: EmbindEnumValue<162>;
    readonly Etc1s: EmbindEnumValue<163>;
    readonly Pvrtc: EmbindEnumValue<164>;
    readonly Pvrtc2: EmbindEnumValue<165>;
    readonly Uastc: EmbindEnumValue<166>;
    readonly Max: EmbindEnumValue<255>;
}
/** A `ColorModel` member object, as returned by getters and accepted by setters. */
export type ColorModel = ColorModelEnum[keyof ColorModelEnum];

/** KHR data format transfer functions. */
export interface TransferFunctionEnum {
    readonly Unspecified: EmbindEnumValue<0>;
    readonly Linear: EmbindEnumValue<1>;
    readonly Srgb: EmbindEnumValue<2>;
    readonly SrgbEotf: EmbindEnumValue<2>;
    readonly Scrgb: EmbindEnumValue<2>;
    readonly ScrgbEotf: EmbindEnumValue<2>;
    readonly Itu: EmbindEnumValue<3>;
    readonly ItuOetf: EmbindEnumValue<3>;
    readonly Bt601: EmbindEnumValue<3>;
    readonly Bt601Oetf: EmbindEnumValue<3>;
    readonly Bt709: EmbindEnumValue<3>;
    readonly Bt709Oetf: EmbindEnumValue<3>;
    readonly Bt2020: EmbindEnumValue<3>;
    readonly Bt2020Oetf: EmbindEnumValue<3>;
    readonly Smtpe170m: EmbindEnumValue<3>;
    readonly Smtpe170mOetf: EmbindEnumValue<3>;
    readonly Smtpe170mEotf: EmbindEnumValue<3>;
    readonly Ntsc: EmbindEnumValue<4>;
    readonly NtscEotf: EmbindEnumValue<4>;
    readonly Slog: EmbindEnumValue<5>;
    readonly SlogOetf: EmbindEnumValue<5>;
    readonly Slog2: EmbindEnumValue<6>;
    readonly Slog2Oetf: EmbindEnumValue<6>;
    readonly Bt1886: EmbindEnumValue<7>;
    readonly Bt1886Eotf: EmbindEnumValue<7>;
    readonly HlgOetf: EmbindEnumValue<8>;
    readonly HlgEotf: EmbindEnumValue<9>;
    readonly PqEotf: EmbindEnumValue<10>;
    readonly PqOetf: EmbindEnumValue<11>;
    readonly DciP3: EmbindEnumValue<12>;
    readonly DciP3Eotf: EmbindEnumValue<12>;
    readonly PalOetf: EmbindEnumValue<13>;
    readonly Pal625Eotf: EmbindEnumValue<14>;
    readonly St240: EmbindEnumValue<15>;
    readonly St240Oetf: EmbindEnumValue<15>;
    readonly St240Eotf: EmbindEnumValue<15>;
    readonly Acescc: EmbindEnumValue<16>;
    readonly AcesccOetf: EmbindEnumValue<16>;
    readonly Acescct: EmbindEnumValue<17>;
    readonly AcescctOetf: EmbindEnumValue<17>;
    readonly AdobeRgb: EmbindEnumValue<18>;
    readonly AdobeRgbEotf: EmbindEnumValue<18>;
    readonly HlgUnnormalizedOetf: EmbindEnumValue<19>;
    readonly Max: EmbindEnumValue<255>;
}
/** A `TransferFunction` member object, as returned by getters and accepted by setters. */
export type TransferFunction = TransferFunctionEnum[keyof TransferFunctionEnum];

/** ASTC block dimensions. */
export interface AstcBlockDimensionEnum {
    readonly D4x4: EmbindEnumValue<0>;
    readonly D5x4: EmbindEnumValue<1>;
    readonly D5x5: EmbindEnumValue<2>;
    readonly D6x5: EmbindEnumValue<3>;
    readonly D6x6: EmbindEnumValue<4>;
    readonly D8x5: EmbindEnumValue<5>;
    readonly D8x6: EmbindEnumValue<6>;
    readonly D10x5: EmbindEnumValue<7>;
    readonly D10x6: EmbindEnumValue<8>;
    readonly D8x8: EmbindEnumValue<9>;
    readonly D10x8: EmbindEnumValue<10>;
    readonly D10x10: EmbindEnumValue<11>;
    readonly D12x10: EmbindEnumValue<12>;
    readonly D12x12: EmbindEnumValue<13>;
    readonly D3x3x3: EmbindEnumValue<14>;
    readonly D4x3x3: EmbindEnumValue<15>;
    readonly D4x4x3: EmbindEnumValue<16>;
    readonly D4x4x4: EmbindEnumValue<17>;
    readonly D5x4x4: EmbindEnumValue<18>;
    readonly D5x5x4: EmbindEnumValue<19>;
    readonly D5x5x5: EmbindEnumValue<20>;
    readonly D6x5x5: EmbindEnumValue<21>;
    readonly D6x6x5: EmbindEnumValue<22>;
    readonly D6x6x6: EmbindEnumValue<23>;
    readonly Max: EmbindEnumValue<23>;
}
/** A `AstcBlockDimension` member object, as returned by getters and accepted by setters. */
export type AstcBlockDimension = AstcBlockDimensionEnum[keyof AstcBlockDimensionEnum];

/** ASTC encoder quality presets. */
export interface AstcQualityLevelEnum {
    readonly Fastest: EmbindEnumValue<0>;
    readonly Fast: EmbindEnumValue<10>;
    readonly Medium: EmbindEnumValue<60>;
    readonly Thorough: EmbindEnumValue<98>;
    readonly Exhaustive: EmbindEnumValue<100>;
    readonly Max: EmbindEnumValue<100>;
}
/** A `AstcQualityLevel` member object, as returned by getters and accepted by setters. */
export type AstcQualityLevel = AstcQualityLevelEnum[keyof AstcQualityLevelEnum];

/** ASTC encoder modes. */
export interface AstcEncoderModeEnum {
    readonly Default: EmbindEnumValue<0>;
    readonly Ldr: EmbindEnumValue<1>;
    readonly Hdr: EmbindEnumValue<2>;
    readonly Max: EmbindEnumValue<2>;
}
/** A `AstcEncoderMode` member object, as returned by getters and accepted by setters. */
export type AstcEncoderMode = AstcEncoderModeEnum[keyof AstcEncoderModeEnum];

/** KHR data format color primaries. */
export interface PrimariesEnum {
    readonly Unspecified: EmbindEnumValue<0>;
    readonly Bt709: EmbindEnumValue<1>;
    readonly Srgb: EmbindEnumValue<1>;
    readonly Bt601Ebu: EmbindEnumValue<2>;
    readonly Bt601Smpte: EmbindEnumValue<3>;
    readonly Bt2020: EmbindEnumValue<4>;
    readonly Bt2100: EmbindEnumValue<4>;
    readonly CieXyz: EmbindEnumValue<5>;
    readonly Aces: EmbindEnumValue<6>;
    readonly Acescc: EmbindEnumValue<7>;
    readonly Ntsc1953: EmbindEnumValue<8>;
    readonly Pal525: EmbindEnumValue<9>;
    readonly DisplayP3: EmbindEnumValue<10>;
    readonly AdobeRgb: EmbindEnumValue<11>;
    readonly Max: EmbindEnumValue<255>;
}
/** A `Primaries` member object, as returned by getters and accepted by setters. */
export type Primaries = PrimariesEnum[keyof PrimariesEnum];

// ---------------------------------------------------------------------------
// Value structs
// ---------------------------------------------------------------------------

/** Returned by `Ktx2Texture.getImageOffset()`. */
export interface ImageOffsetResult {
    error: KtxErrorCode;
    /** Byte offset of the image within the texture data buffer. */
    offset: number;
}

/** Returned by `Ktx2Texture.getComponentInfo()`, or `null` on error. */
export interface ComponentInfo {
    numComponents: number;
    componentSize: number;
}

/** Returned by `Ktx2Texture.getKVPair(index)`, or `null` on error. */
export interface KVPair {
    key: string;
    value: Uint8Array;
}

/**
 * Returned by `Ktx2Texture.glUpload()`. `error` is the WebGL error (`0` on success),
 * `object` the created `WebGLTexture` (`null` on failure), `target` the GL texture target.
 */
export interface WebGLUploadResult {
    error: number;
    object: WebGLTexture | null;
    target: number;
    ktxError: KtxErrorCode;
}

/** View dimension of the `GPUTexture` created by `Ktx2Texture.wgpuUpload()`. */
export type WebGPUUploadTarget = "1d" | "2d" | "2d-array" | "3d" | "cube" | "cube-array";

/**
 * Returned by `Ktx2Texture.wgpuUpload()`. `error` is the `KtxErrorCode` (`0` on success),
 * `object` the created `GPUTexture` (`null` on failure).
 */
export interface WebGPUUploadResult {
    error: number;
    object: GPUTexture | null;
    target: WebGPUUploadTarget;
    ktxError: KtxErrorCode;
}

/** Bytes accepted by the bindings wherever a `Uint8Array` is expected. */
export type ByteArray = Uint8Array | ArrayLike<number>;

/**
 * Callback passed to Ktx2Texture.iterateLevels(), iterateLevelFaces() and iterateLoadLevelFaces().
 *
 * pixels is a fresh Uint8Array copy of the level or face data, so it stays valid after the callback returns.
 * Return undefined or null to continue, or a KtxErrorCode other than Success to stop iteration early
 * (that code is then returned by the iterate method).
 */
export type IterateCallback = (
    mipLevel: number,
    face: number,
    width: number,
    height: number,
    depth: number,
    pixels: Uint8Array,
) => KtxErrorCode | void | null;

export interface TextureCreateInfo extends EmbindClassHandle {
    /** `VkFormat` value. */
    vkFormat: number;
    baseWidth: number;
    baseHeight: number;
    baseDepth: number;
    numDimensions: number;
    numLevels: number;
    numLayers: number;
    numFaces: number;
    isArray: boolean;
    /** `true` when `numFaces` is 6. Setting it to `true` sets `numFaces` to 6. */
    isCubemap: boolean;
    generateMipmaps: boolean;
}

export interface AstcParams extends EmbindClassHandle {
    qualityLevel: AstcQualityLevel;
    verbose: boolean;
    blockDimension: AstcBlockDimension;
    /** Up to 4 characters, e.g. `"rgba"`. */
    inputSwizzle: string;
    mode: AstcEncoderMode;
    normalMap: boolean;
    threadCount: number;
    perceptual: boolean;
}

export interface BasisParams extends EmbindClassHandle {
    compressionLevel: number;
    qualityLevel: number;
    normalMap: boolean;
    threadCount: number;
    uastc: boolean;
    /** `UastcFlags` bitmask (OR of `.value`s). */
    uastcFlags: number;
    uastcRDO: boolean;
    uastcRDOQualityScalar: number;
    verbose: boolean;
    /** Up to 4 characters, e.g. `"rgba"`. */
    inputSwizzle: string;
    maxEndpoints: number;
    endpointRDOThreshold: number;
    maxSelectors: number;
    selectorRDOThreshold: number;
    noEndpointRDO: boolean;
    noSelectorRDO: boolean;
    separateRGToRGB_A: boolean;
    preSwizzle: boolean;
    uastcRDODictSize: number;
    uastcRDOMaxSmoothBlockErrorScale: number;
    uastcRDOMaxSmoothBlockStdDev: number;
    uastcRDODontFavorSimplerModes: boolean;
    uastcRDONoMultithreading: boolean;
    /**
     * Forbid use of the SSE instruction set (ignored if the CPU does not support SSE). Default false.
     */
    noSSE: boolean;
}

// ---------------------------------------------------------------------------
// Ktx2Texture
// ---------------------------------------------------------------------------

export interface Ktx2Texture extends EmbindClassHandle {
    isValid(): boolean;
    getLastError(): KtxErrorCode;
    getWidth(): number;
    getHeight(): number;
    getDepth(): number;
    getNumDimensions(): number;
    getNumLevels(): number;
    getNumLayers(): number;
    getNumFaces(): number;
    /** `VkFormat` value. */
    getVkFormat(): number;
    getSupercompressionScheme(): SupercompressionScheme;
    getColorModel(): ColorModel;
    getTransferFunction(): TransferFunction;
    getPrimaries(): Primaries;
    setTransferFunction(transferFunction: TransferFunction): KtxErrorCode;
    setPrimaries(primaries: Primaries): KtxErrorCode;
    isArray(): boolean;
    isCubemap(): boolean;
    isCompressed(): boolean;
    getGenerateMipmaps(): boolean;
    needsTranscoding(): boolean;
    getDataSize(): number;
    getDataSizeUncompressed(): number;
    /** Loads image data that was skipped by creating with `TextureCreateFlags.NoFlags`. */
    loadImageData(): KtxErrorCode;
    loadDeflatedImageData(): KtxErrorCode;
    /** Copy of the texture data buffer. */
    getData(): Uint8Array;
    /** Copy of one image, or `null` if the level/layer/face is invalid or not loaded. */
    getImage(level: number, layer: number, faceSlice: number): Uint8Array | null;
    getImageOffset(level: number, layer: number, faceSlice: number): ImageOffsetResult;
    getImageSize(level: number): number;
    getLevelSize(level: number): number;
    getRowPitch(level: number): number;
    getElementSize(): number;
    getPremultipliedAlpha(): boolean;
    getNumComponents(): number;
    getComponentInfo(): ComponentInfo | null;
    /** Copy of the DFD bytes, starting with `dfdTotalSize`. */
    getDfd(): Uint8Array;
    getDfdSize(): number;
    /** Orientation string such as `"rd"`, or `""` on error. */
    getOrientation(): string;
    /** True if the texture is a video texture. */
    isVideo(): boolean;
    /** Duration of the video texture, in timescale units. */
    getDuration(): number;
    /** Timescale of the video texture (units per second). */
    getTimescale(): number;
    /** Loop count of the video texture. */
    getLoopcount(): number;
    /**
     * Calls callback once per mip level, from the smallest level to the base level.
     * Only supported when the supercompression scheme is SupercompressionScheme.None.
     */
    iterateLevels(callback: IterateCallback): KtxErrorCode;
    /** Calls callback once per mip level, or once per face of each level for non-array cubemaps. */
    iterateLevelFaces(callback: IterateCallback): KtxErrorCode;
    /**
     * Like iterateLevelFaces(), but loads each level from the source while iterating.
     * Only valid for textures created with TextureCreateFlags.NoFlags.
     */
    iterateLoadLevelFaces(callback: IterateCallback): KtxErrorCode;
    setImageFromMemory(level: number, layer: number, faceSlice: number, bytes: ByteArray): KtxErrorCode;
    /** Serializes the texture to a KTX2 file in memory, or `null` on error. */
    writeToMemory(): Uint8Array | null;
    transcodeBasis(format: TranscodeFormat, transcodeFlags?: number): KtxErrorCode;
    compressBasis(quality: number): KtxErrorCode;
    compressBasisEx(params: BasisParams): KtxErrorCode;
    compressAstc(quality: number): KtxErrorCode;
    compressAstcEx(params: AstcParams): KtxErrorCode;
    decodeAstc(): KtxErrorCode;
    deflateZstd(compressionLevel: number): KtxErrorCode;
    deflateZlib(compressionLevel: number): KtxErrorCode;
    convertCompact(vkFormat: number): Ktx2Texture;
    createCopy(): Ktx2Texture;
    addKVPairString(key: string, value: string): KtxErrorCode;
    addKVPair(key: string, bytes: ByteArray): KtxErrorCode;
    deleteKVPair(key: string): KtxErrorCode;
    /** Copy of the value bytes, or `null` if the key is not found. */
    findValue(key: string): Uint8Array | null;
    getKVPairCount(): number;
    getKVPair(index: number): KVPair | null;
    /** Copy of the raw key/value data. */
    getKVData(): Uint8Array;
    getKVDataLen(): number;
    /**
     * Uploads the texture to the WebGL context passed as `preinitializedWebGLContext`
     * (registered and made current on first use), or to the context that is already current.
     */
    glUpload(): WebGLUploadResult;
    /**
     * Uploads the texture to WebGPU. `device` defaults to `preinitializedWebGPUDevice`;
     * `usage` is the `GPUTextureUsage` of the created texture (`0` = `TextureBinding | CopyDst`).
     */
    wgpuUpload(device?: GPUDevice | null, usage?: number): WebGPUUploadResult;
    /** Destroys the underlying libktx texture; the instance becomes invalid. */
    reset(): void;
}

export interface Ktx2TextureConstructor {
    new (): Ktx2Texture;
    /** Creates an empty texture with allocated storage. */
    create(createInfo: TextureCreateInfo, storageAllocation?: TextureCreateStorage): Ktx2Texture;
    /** Loads a KTX2 file from memory. `createFlags` defaults to `TextureCreateFlags.LoadImageData`. */
    createFromMemory(bytes: ByteArray, createFlags?: number): Ktx2Texture;
}

// ---------------------------------------------------------------------------
// Emscripten runtime objects
// ---------------------------------------------------------------------------

/** Emscripten's WebGL context registry (`Module.GL`). */
export interface EmscriptenGL {
    /** JS WebGL objects indexed by GL texture name; `glUpload().object` comes from here. */
    textures: Array<WebGLTexture | null | undefined>;
    contexts: Array<{ GLctx: WebGLRenderingContext | WebGL2RenderingContext } | null | undefined>;
    currentContext: { GLctx: WebGLRenderingContext | WebGL2RenderingContext } | null;
    createContext(canvas: HTMLCanvasElement | OffscreenCanvas, attributes?: WebGLContextAttributes & { majorVersion?: number; minorVersion?: number }): number;
    /**
     * Registers an existing WebGL context in Emscripten's GL context table and returns its handle
     * (a `number`, usable with `makeContextCurrent`, `getContext` and `deleteContext`).
     * `webGLContextAttributes.majorVersion` selects WebGL 1 (`1`) or WebGL 2 (`2`).
     */
    registerContext(
        ctx: WebGLRenderingContext | WebGL2RenderingContext,
        webGLContextAttributes: WebGLContextAttributes & { majorVersion?: number; minorVersion?: number; enableExtensionsByDefault?: boolean },
    ): number;
    makeContextCurrent(contextHandle: number): boolean;
    getContext(contextHandle: number): { GLctx: WebGLRenderingContext | WebGL2RenderingContext } | null;
    deleteContext(contextHandle: number): void;
}

/** emdawnwebgpu's WebGPU runtime (`Module.WebGPU`). */
export interface EmscriptenWebGPU {
    /** Maps a JS `GPUDevice` to an emdawnwebgpu device pointer. */
    importJsDevice(device: GPUDevice, parentPtr?: number): number;
    /** Returns the JS object (e.g. `GPUTexture`) for an emdawnwebgpu pointer. */
    getJsObject(ptr: number): object | undefined;
}

// ---------------------------------------------------------------------------
// Module
// ---------------------------------------------------------------------------

export interface RisKtx2Module {
    /** Emscripten's WebGL context registry. */
    GL: EmscriptenGL;
    /** emdawnwebgpu's WebGPU runtime. */
    WebGPU: EmscriptenWebGPU;
    /** The `instantiateWasm` option passed to `createRisKtx2Module`, if any. */
    instantiateWasm?: RisKtx2ModuleOptions["instantiateWasm"];
    /** WebGL context used by `Ktx2Texture.glUpload()`. */
    preinitializedWebGLContext?: WebGLRenderingContext | WebGL2RenderingContext;
    /** WebGPU device used by `Ktx2Texture.wgpuUpload()` when no device is passed. */
    preinitializedWebGPUDevice?: GPUDevice;

    readonly KtxErrorCode: KtxErrorCodeEnum;
    readonly TextureCreateFlags: TextureCreateFlagsEnum;
    readonly TextureCreateStorage: TextureCreateStorageEnum;
    readonly TranscodeFormat: TranscodeFormatEnum;
    readonly TranscodeFlags: TranscodeFlagsEnum;
    readonly UastcFlags: UastcFlagsEnum;
    readonly SupercompressionScheme: SupercompressionSchemeEnum;
    readonly ColorModel: ColorModelEnum;
    readonly TransferFunction: TransferFunctionEnum;
    readonly AstcBlockDimension: AstcBlockDimensionEnum;
    readonly AstcQualityLevel: AstcQualityLevelEnum;
    readonly AstcEncoderMode: AstcEncoderModeEnum;
    readonly Primaries: PrimariesEnum;

    TextureCreateInfo: { new (): TextureCreateInfo };
    AstcParams: { new (): AstcParams };
    BasisParams: { new (): BasisParams };
    Ktx2Texture: Ktx2TextureConstructor;

    errorString(error: KtxErrorCode): string;
    /** Human-readable name of a supercompression scheme. */
    supercompressionSchemeString(scheme: SupercompressionScheme): string;
    /** Human-readable name of a Basis transcode target format. */
    transcodeFormatString(format: TranscodeFormat): string;
    /** Enables libktx logging to the console. */
    enableLogging(): void;
    isLoggingEnabled(): boolean;
}

/** Options passed to `createRisKtx2Module`. */
export interface RisKtx2ModuleOptions {
    /** Resolves the URL of `ris_ktx2.wasm` / `ris_ktx2_mt.wasm` (and pthread workers). */
    locateFile?: (path: string, prefix: string) => string;
    /** Instantiates the WebAssembly module yourself, e.g. from bytes already loaded. */
    instantiateWasm?: (
        imports: WebAssembly.Imports,
        successCallback: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
    ) => WebAssembly.Exports | Promise<WebAssembly.Exports> | void;
    /** WebGL context used by `Ktx2Texture.glUpload()`. */
    preinitializedWebGLContext?: WebGLRenderingContext | WebGL2RenderingContext;
    /** WebGPU device used by `Ktx2Texture.wgpuUpload()` when no device is passed. */
    preinitializedWebGPUDevice?: GPUDevice;
    print?: (text: string) => void;
    printErr?: (text: string) => void;
    onAbort?: (reason: unknown) => void;
    onRuntimeInitialized?: () => void;
    /** URL of the main script, used by the pthreads build to spawn workers. */
    mainScriptUrlOrBlob?: string | Blob;
}

declare function createRisKtx2Module(moduleArg?: RisKtx2ModuleOptions): Promise<RisKtx2Module>;
export default createRisKtx2Module;
