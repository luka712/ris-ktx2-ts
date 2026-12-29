import type {Ktx2Texture} from "./ktx2-texture";

/**
 * KTX Data Format Descriptor (DFD) color primaries, as reported by
 * {@link Ktx2Texture.primaries}.
 *
 * The name, member names and numeric values follow the Khronos Data Format
 * Specification's `khr_df_primaries_e`, so they can be looked up directly in
 * the spec.
 */
export enum KtxDFPrimaries {
    /** Color primaries are unspecified. */
    UNSPECIFIED = 0,

    /** ITU-R BT.709 / sRGB color primaries. */
    BT709 = 1,

    /** Alias for {@link KtxDFPrimaries.BT709}. */
    SRGB = 1,

    /** ITU-R BT.601 (625-line EBU) color primaries. */
    BT601_EBU = 2,

    /** ITU-R BT.601 (525-line SMPTE C) color primaries. */
    BT601_SMPTE = 3,

    /** ITU-R BT.2020 / BT.2100 color primaries. */
    BT2020 = 4,

    /** Alias for {@link KtxDFPrimaries.BT2020}. */
    BT2100 = 4,

    /** CIE 1931 XYZ color primaries. */
    CIEXYZ = 5,

    /** Academy Color Encoding System (ACES) primaries. */
    ACES = 6,

    /** ACEScc / ACEScg (AP1) color primaries. */
    ACESCC = 7,

    /** Legacy NTSC 1953 color primaries. */
    NTSC1953 = 8,

    /** Legacy PAL 525-line color primaries. */
    PAL525 = 9,

    /** Display P3 color primaries. */
    DISPLAYP3 = 10,

    /** Adobe RGB (1998) color primaries. */
    ADOBERGB = 11
}
