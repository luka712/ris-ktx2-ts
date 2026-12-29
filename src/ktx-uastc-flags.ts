/**
 * UASTC encoding configuration flags.
 *
 * Packed bitfield matching libktx `ktx_pack_uastc_flag_bits_e`.
 * Bits 0–3 hold the compression level ({@link KtxUastcFlags.LevelMask}).
 * {@link KtxUastcFlags.FavorUastcError} is `8`, so it sits inside that mask:
 * combining it with a level changes the value `LEVEL_MASK` extracts.
 * Hints at bit 4 and above (`16`, `64`, `128`, `256`) combine with a level
 * with bitwise OR and leave bits 0–3 unchanged.
 *
 * Set them on {@link KtxBasisParams.uastcFlags}.
 */
export enum KtxUastcFlags {
    /**
     * Fastest compression (lowest quality, highest speed). About 43.45 dB.
     */
    LevelFastest = 0,

    /**
     * Faster compression. About 46.49 dB.
     */
    LevelFaster = 1,

    /**
     * Default compression level. About 47.47 dB.
     */
    LevelDefault = 2,

    /**
     * Slower compression (higher quality). About 48.01 dB.
     */
    LevelSlower = 3,

    /**
     * Very slow compression (highest quality). About 48.24 dB.
     */
    LevelVerySlow = 4,

    /**
     * Mask for the compression level in bits 0–3.
     */
    LevelMask = 15,

    /**
     * Optimize encoding for the lowest UASTC reconstruction error.
     */
    FavorUastcError = 8,

    /**
     * Optimize encoding for the lowest BC7 decode error.
     */
    FavorBc7Error = 16,

    /**
     * Hint to optimize for faster ETC1 transcoding.
     */
    Etc1FasterHints = 64,

    /**
     * Hint to optimize for the fastest ETC1 transcoding.
     */
    Etc1FastestHints = 128,

    /**
     * Disables flip-and-individual optimizations for ETC1 transcoding.
     */
    Etc1DisableFlipAndIndividual = 256,
}
