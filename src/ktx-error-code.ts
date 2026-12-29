/**
 * Result codes returned by KTX2 texture operations.
 *
 * Names and numeric values match libktx `ktx_error_code_e`.
 * `KTX_ERROR_MAX_ENUM` is not a member: in libktx it aliases
 * {@link KtxErrorCode.DecompressChecksumError} and is not a distinct result.
 *
 * {@link Ktx2Texture} methods return the code libktx reported. In
 * practice the libktx WebAssembly build reports most failures as
 * {@link KtxErrorCode.InvalidOperation}. A value that is not a member is
 * logged with `console.error` and reported as
 * {@link KtxErrorCode.InvalidOperation}.
 */
export enum KtxErrorCode {
    /** The operation succeeded. */
    Success = 0,

    /** The file data does not match the KTX specification. */
    FileDataError = 1,

    /** The file is a pipe or a named pipe. */
    FileIsPipe = 2,

    /** The target file could not be opened. */
    FileOpenFailed = 3,

    /** The operation would exceed the maximum file size. */
    FileOverflow = 4,

    /** Reading the file failed. */
    FileReadError = 5,

    /** Seeking in the file failed. */
    FileSeekError = 6,

    /** The file ended before the requested data was read. */
    FileUnexpectedEof = 7,

    /** Writing the file failed. */
    FileWriteError = 8,

    /** An OpenGL call failed. */
    GlError = 9,

    /** The operation is not allowed in the current state. */
    InvalidOperation = 10,

    /** A parameter value was not valid. */
    InvalidValue = 11,

    /** A metadata key was missing, or a required GPU entry point was not found. */
    NotFound = 12,

    /** Not enough memory to complete the operation. */
    OutOfMemory = 13,

    /** Transcoding a block-compressed texture failed. */
    TranscodeFailed = 14,

    /** The file is not a KTX file. */
    UnknownFileFormat = 15,

    /** The file requests a texture type this library does not support. */
    UnsupportedTextureType = 16,

    /** The feature is not built into this library, or it is not implemented yet. */
    UnsupportedFeature = 17,

    /** An OpenGL or Vulkan dependency is not linked into the application. */
    LibraryNotLinked = 18,

    /** The decompressed byte count does not match the expected size. */
    DecompressLengthError = 19,

    /** A checksum did not match while decompressing. */
    DecompressChecksumError = 20,
}
