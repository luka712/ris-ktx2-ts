import type {Ktx2Texture} from "./ktx2-texture";

/**
 * KTX Data Format Descriptor (DFD) color model, as reported by
 * {@link Ktx2Texture.colorModel}.
 *
 * The name, member names and numeric values follow the Khronos Data Format
 * Specification's `khr_df_model_e`, so they can be looked up directly in
 * the spec.
 */
export enum KtxDFModel {
    /** Color model is unspecified. */
    UNSPECIFIED = 0,

    /** Color primaries (red, green, blue) + alpha, depth and stencil. */
    RGBSDA = 1,

    /** Color differences (Y', Cb, Cr) + alpha, depth and stencil. */
    YUVSDA = 2,

    /** Color differences (Y', I, Q) + alpha, depth and stencil. */
    YIQSDA = 3,

    /** Perceptual color (CIE L*a*b*) + alpha, depth and stencil. */
    LABSDA = 4,

    /** Subtractive colors (cyan, magenta, yellow, black) + alpha. */
    CMYKA = 5,

    /** Non-color coordinate data (X, Y, Z, W). */
    XYZW = 6,

    /** Hue, saturation, value, hue angle on color circle, plus alpha. */
    HSVA_ANG = 7,

    /** Hue, saturation, lightness, hue angle on color circle, plus alpha. */
    HSLA_ANG = 8,

    /** Hue, saturation, value, hue on color hexagon, plus alpha. */
    HSVA_HEX = 9,

    /** Hue, saturation, lightness, hue on color hexagon, plus alpha. */
    HSLA_HEX = 10,

    /** Lightweight approximate color difference (luma, orange, green). */
    YCGCOA = 11,

    /** ITU BT.2020 constant luminance YcCbcCrc. */
    YCCBCCRC = 12,

    /** ITU BT.2100 constant intensity ICtCp. */
    ICTCP = 13,

    /** CIE 1931 XYZ color coordinates (X, Y, Z). */
    CIEXYZ = 14,

    /** CIE 1931 xyY color coordinates (x, y, Y). */
    CIEXYY = 15,

    /** Direct3D BC1 / S3TC DXT1 block compression with optional 1-bit alpha. */
    BC1A = 128,

    /** Alias for {@link KtxDFModel.BC1A}. */
    DXT1A = 128,

    /** Direct3D BC2 / S3TC DXT2/DXT3 block compression. */
    BC2 = 129,

    /** Alias for {@link KtxDFModel.BC2}. */
    DXT2 = 129,

    /** Alias for {@link KtxDFModel.BC2}. */
    DXT3 = 129,

    /** Direct3D BC3 / S3TC DXT4/DXT5 block compression. */
    BC3 = 130,

    /** Alias for {@link KtxDFModel.BC3}. */
    DXT4 = 130,

    /** Alias for {@link KtxDFModel.BC3}. */
    DXT5 = 130,

    /** Direct3D BC4 / ATI1N / DXT5A single-channel block compression. */
    BC4 = 131,

    /** Alias for {@link KtxDFModel.BC4}. */
    ATI1N = 131,

    /** Alias for {@link KtxDFModel.BC4}. */
    DXT5A = 131,

    /** Direct3D BC5 / ATI2N / DXN two-channel block compression. */
    BC5 = 132,

    /** Alias for {@link KtxDFModel.BC5}. */
    ATI2N_XY = 132,

    /** Alias for {@link KtxDFModel.BC5}. */
    DXN = 132,

    /** Direct3D BC6H HDR block compression. */
    BC6H = 133,

    /** Direct3D BC7 block compression. */
    BC7 = 134,

    /** Ericsson Texture Compression 1 (ETC1). */
    ETC1 = 160,

    /** Ericsson Texture Compression 2 (ETC2) and EAC. */
    ETC2 = 161,

    /** Adaptive Scalable Texture Compression (ASTC). */
    ASTC = 162,

    /** Basis Universal ETC1S. */
    ETC1S = 163,

    /** PowerVR Texture Compression (PVRTC). */
    PVRTC = 164,

    /** PowerVR Texture Compression 2 (PVRTC2). */
    PVRTC2 = 165,

    /** Basis Universal UASTC. */
    UASTC = 166
}
