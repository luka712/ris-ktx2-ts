/**
 * One entry of the KTX2 level index (libktx `ktxLevelIndexEntry`).
 *
 * Values are the raw 64-bit fields from the file. Unlike libktx, which
 * rebases `byteOffset` to the start of its in-memory image data after loading,
 * `byteOffset` here is from the start of the KTX2 file.
 */
export interface IKtxLevelIndex {
    /** Offset of the level from the start of the KTX2 file, in bytes. */
    readonly byteOffset: bigint;
    /** Stored size of the level in bytes. Smaller than `uncompressedByteLength` when the level is supercompressed. */
    readonly byteLength: bigint;
    /** Size of the level in bytes after supercompression is undone. */
    readonly uncompressedByteLength:bigint;
}
