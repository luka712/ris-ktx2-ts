import type {KtxErrorCode} from "./ktx-error-code";

/**
 * Result of uploading a KTX texture to WebGPU.
 *
 * Contains the upload status and, when successful, the created GPU texture
 * and its view dimension.
 */
export interface KtxWebGPUUploadResult {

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
     * `"1d"`, `"2d"`, `"2d-array"`, `"3d"`, `"cube"`, or `"cube-array"`.
     */
    target: GPUTextureViewDimension;

    /**
     * libktx result of the upload. {@link KtxErrorCode.Success} on success.
     *
     * The same code as {@link KtxWebGPUUploadResult.error}.
     */
    ktxError: KtxErrorCode;
}
