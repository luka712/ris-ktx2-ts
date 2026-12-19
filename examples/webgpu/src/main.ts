// Minimal ris-ktx2 usage: encode a PNG two ways and draw both with WebGPU.
// Helpers for the image, WebGPU drawing and captions are in image.ts, gpu.ts and ui.ts.
import {
    type IKtx2Texture,
    Ktx2Factory,
    KtxAstcBlockDimension,
    KtxErrorCode,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
    VkFormat
} from "ris-ktx2";
import {loadPixels, tint} from "./image";
import {drawTexture, drawTextureArray, requestDevice} from "./gpu";
import {kb, setText, setTexInfo} from "./ui";

if (!navigator.gpu) {
    setText("#info", "WebGPU is not available in this browser. Try the WebGL example instead.");
    throw new Error("WebGPU is not available");
}

// Most texture methods return a KtxErrorCode instead of throwing.
function check(code: KtxErrorCode, what: string): void {
    if (code !== KtxErrorCode.SUCCESS) throw new Error(`${what} failed: ${KtxErrorCode[code]}`);
}

const pixels = await loadPixels("/test-pattern.png", "#original");
const device = await requestDevice();

// Load libktx (WASM) once. gpuUpload creates textures on the device passed here.
const factory = new Ktx2Factory();
await factory.initializeAsync({preinitializedGPUDevice: device});

// UNORM, not SRGB: the bytes already hold sRGB values and are displayed as-is, like the 2D canvas.
function createFromPixels(): IKtx2Texture {
    const texture = factory.create({baseWidth: pixels.width, baseHeight: pixels.height, vkFormat: VkFormat.R8G8B8A8_UNORM});
    check(texture.setImageFromMemory(0, 0, 0, pixels.data), "setImageFromMemory");
    return texture;
}

// 1. Basis: encode, save to KTX2 bytes, load them back, transcode for this GPU, upload.
const encoded = createFromPixels();
check(encoded.compressBasis({uastc: true}), "compressBasis");
const view = encoded.writeToMemory();
// The view points into WASM memory, so copy it before delete() frees it.
const ktx2Bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
encoded.delete();

const target = device.features.has("texture-compression-bc") ? {name: "BC7", format: KtxTranscodeFormat.BC7_RGBA}
    : device.features.has("texture-compression-astc") ? {name: "ASTC 4x4", format: KtxTranscodeFormat.ASTC_4X4_RGBA}
    : {name: "RGBA32", format: KtxTranscodeFormat.RGBA32};
const loaded = factory.createFromBuffer(ktx2Bytes);
check(loaded.transcodeBasis(target.format, KtxTranscodeFlags.NONE), "transcodeBasis");
const basisUpload = loaded.gpuUpload();
if (basisUpload.error || !basisUpload.object) throw new Error(`gpuUpload failed: ${basisUpload.error}`);
const basisTexture = basisUpload.object;
drawTexture(device, "#basis", basisTexture);
loaded.delete();
setText("#basis-info", `UASTC KTX2: ${kb(ktx2Bytes.byteLength)}, transcoded to ${target.name}.`);
setTexInfo("#basis-tex-info", {
    type: `2D, ${pixels.width}x${pixels.height}`,
    encode: `Basis UASTC, ${kb(ktx2Bytes.byteLength)}`,
    transcode: target.name,
    upload: `gpuUpload, 2d, ${basisTexture.format}`,
});

// 2. ASTC: encode directly (8x8 blocks here; 4x4 by default) and upload, no transcoding.
const astc = createFromPixels();
check(astc.compressAstc({
    blockDimension: KtxAstcBlockDimension.D8x8,
}), "compressAstc");
const astcSize = astc.dataSize;
const astcSupported = device.features.has("texture-compression-astc");
let astcInfo = `ASTC 8x8: ${kb(astcSize)}`;
if (!astcSupported) {
    // No ASTC on this GPU: decode back to RGBA8 to still show the result.
    check(astc.decodeAstc(), "decodeAstc");
    astcInfo += " (ASTC not supported on this GPU, shown decoded to RGBA).";
}
const astcUpload = astc.gpuUpload();
if (astcUpload.error || !astcUpload.object) throw new Error(`gpuUpload failed: ${astcUpload.error}`);
const astcTexture = astcUpload.object;
drawTexture(device, "#astc", astcTexture);
astc.delete();
setText("#astc-info", astcInfo);
setTexInfo("#astc-tex-info", {
    type: `2D, ${pixels.width}x${pixels.height}`,
    encode: `ASTC 8x8, ${kb(astcSize)}`,
    transcode: astcSupported ? "none" : "decoded to RGBA32",
    upload: `gpuUpload, 2d, ${astcTexture.format}`,
});

// 3. 2D array: one tinted copy of the image per layer, kept as RGBA8 (no compression).
const LAYER_TINTS = [[1, 1, 1], [1, 0.4, 0.4], [0.4, 1, 0.4], [0.4, 0.4, 1]];
const array = factory.create({
    baseWidth: pixels.width,
    baseHeight: pixels.height,
    vkFormat: VkFormat.R8G8B8A8_UNORM,
    numLayers: LAYER_TINTS.length,
    isArray: true,
});
LAYER_TINTS.forEach((rgb, layer) => check(array.setImageFromMemory(0, layer, 0, tint(pixels.data, rgb)), "setImageFromMemory"));
// gpuUpload creates a texture with one array layer per KTX layer.
const arrayUpload = array.gpuUpload();
if (arrayUpload.error || !arrayUpload.object) throw new Error(`gpuUpload failed: ${arrayUpload.error}`);
const arrayTexture = arrayUpload.object;
drawTextureArray(device, "#array", arrayTexture);
setText("#array-info", `2D array: ${array.numLayers} layers, RGBA8 ${kb(array.dataSize)}.`);
setTexInfo("#array-tex-info", {
    type: `2D array, ${pixels.width}x${pixels.height}, ${array.numLayers} layers`,
    encode: `RGBA8, ${kb(array.dataSize)}`,
    transcode: "none",
    upload: `gpuUpload, 2d-array, ${arrayTexture.format}`,
});
array.delete();

setText("#info", `${pixels.width}x${pixels.height} RGBA: ${kb(pixels.data.byteLength)}.`);
