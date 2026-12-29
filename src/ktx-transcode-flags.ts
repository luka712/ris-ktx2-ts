import type { KtxErrorCode } from "./ktx-error-code";

/**
 * Flags that select options for Basis Universal transcoding.
 *
 * Numeric values match the libktx `ktx_transcode_flag_bits_e` enumerators.
 *
 * Combine them with bitwise OR. {@link Ktx2Texture.transcodeBasis} passes
 * the value to libktx unchanged and returns {@link KtxErrorCode.InvalidValue}
 * for bits that are not members.
 */
export enum KtxTranscodeFlags {
    /** No options. */
    None = 0,

    /**
     * For PVRTC1, decode a non-power-of-two ETC1S level to the next larger
     * power of two.
     *
     * libktx still documents this option as not implemented. It is ignored
     * when the slice dimensions are already powers of two.
     */
    PvrtcDecodeToNextPow2 = 2,

    /**
     * When transcoding to an opaque format, decode the alpha slice instead of
     * the color slice if the Basis data has alpha. Has no effect when there
     * is no alpha data. Only opaque targets are affected, and
     * {@link Ktx2Texture.transcodeBasis} does not support any opaque target
     * in this version.
     */
    TranscodeAlphaDataToOpaqueFormats = 4,

    /**
     * Request a higher-quality transcode of UASTC to BC1, BC3, ETC2 EAC R11,
     * or ETC2 EAC RG11. Unused by other UASTC transcode targets.
     */
    HighQuality = 32,
}
