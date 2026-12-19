/**
 * Result of uploading a KTX texture to WebGPU.
 *
 * Contains the upload status and, when successful, the created GPU texture
 * and its view dimension.
 */
export interface IKtxWebGPUUploadResult {

    /**
     * Upload status. `0` means success.
     */
    error: number;

    /**
     * The WebGPU texture created by the upload.
     *
     * Undefined if the upload failed.
     */
    object?: GPUTexture;

    /**
     * The WebGPU view dimension of the uploaded texture.
     *
     * `"2d"`, `"2d-array"`, or `"cube"`.
     */
    target: GPUTextureViewDimension;
}
