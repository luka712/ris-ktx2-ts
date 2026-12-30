/**
 * ASTC encoder quality levels.
 *
 * Higher quality levels generally produce better compression quality
 * at the cost of increased encoding time.
 */
export enum KtxAstcQualityLevel {
    /** Fastest encoding with the lowest compression effort. */
    Fastest = "FASTEST",
    /** Fast encoding with low compression effort. */
    Fast = "FAST",
    /** Balanced encoding speed and compression quality. */
    Medium = "MEDIUM",
    /** Thorough encoding with higher compression quality. */
    Thorough = "THOROUGH",
    /** Exhaustive encoding with the highest compression effort. */
    Exhaustive = "EXHAUSTIVE",
}