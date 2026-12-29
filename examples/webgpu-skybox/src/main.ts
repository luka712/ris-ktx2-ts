// Encode six skybox faces as a KTX2 cubemap, load it back, and draw it with WebGPU.
// Helpers for the images, camera, and captions are in image.ts, gpu.ts, and ui.ts.
import {
    Ktx2Factory,
    KtxErrorCode,
    KtxUastcFlags,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
    VkFormat
} from "ris-ktx2";
import {loadCubeFaces} from "./image";
import {createSkyboxDrawer, requestDevice} from "./gpu";
import {kb, setText, setTexInfo} from "./ui";

if (!navigator.gpu) {
    setText("#info", "WebGPU is not available in this browser. Try the WebGL skybox example instead.");
    throw new Error("WebGPU is not available");
}

// Most texture methods return a KtxErrorCode instead of throwing.
function check(code: KtxErrorCode, what: string): void {
    if (code !== KtxErrorCode.Success) throw new Error(`${what} failed: ${KtxErrorCode[code]}`);
}

const faces = await loadCubeFaces();
const device = await requestDevice();

// Load ris_ktx2 (WASM) once. gpuUpload creates textures on the device passed here.
const factory = new Ktx2Factory();
await factory.initializeAsync({preinitializedGPUDevice: device});

// UNORM, not SRGB: the bytes already hold sRGB values and are displayed as-is.
const encoded = factory.create({
    baseWidth: faces.width,
    baseHeight: faces.height,
    numFaces: 6,
    isCubemap: true,
    vkFormat: VkFormat.R8G8B8A8_UNORM,
});
faces.faces.forEach((pixels, face) => check(encoded.setImageFromMemory(0, 0, face, pixels), "setImageFromMemory"));
check(encoded.compressBasis({uastc: true, uastcFlags: KtxUastcFlags.LevelFastest}), "compressBasis");
const view = encoded.writeToMemory();
// The view points into WASM memory, so copy it before delete() frees it.
const ktx2Bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
encoded.delete();

const target = device.features.has("texture-compression-bc") ? {name: "BC7", format: KtxTranscodeFormat.BC7_RGBA}
    : device.features.has("texture-compression-astc") ? {name: "ASTC 4x4", format: KtxTranscodeFormat.ASTC_4x4_RGBA}
    : device.features.has("texture-compression-etc2") ? {name: "ETC2", format: KtxTranscodeFormat.ETC2_RGBA}
    : {name: "RGBA32", format: KtxTranscodeFormat.RGBA32};
const loaded = factory.createFromBuffer(ktx2Bytes);
check(loaded.transcodeBasis(target.format, KtxTranscodeFlags.None), "transcodeBasis");
const uploaded = loaded.gpuUpload();
if (uploaded.error || !uploaded.object) throw new Error(`gpuUpload failed: ${uploaded.error}`);
const texture = uploaded.object;
const numFaces = loaded.numFaces;
loaded.delete();

setText("#info", `${faces.width}x${faces.height} cubemap, ${numFaces} faces.`);
setText("#skybox-info", `UASTC fastest KTX2: ${kb(ktx2Bytes.byteLength)}, transcoded to ${target.name}.`);
setTexInfo("#skybox-tex-info", {
    type: `cube, ${faces.width}x${faces.height}`,
    encode: `Basis UASTC fastest, ${kb(ktx2Bytes.byteLength)}`,
    transcode: target.name,
    upload: `gpuUpload, cube, ${texture.format}`,
});
setText("#credit", "Skybox: Venice Sunset from Poly Haven (CC0). Drag to look around.");

// Start facing +Z, where the sunset is. Drag to rotate.
const draw = createSkyboxDrawer(device, "#skybox", texture);
let yaw = Math.PI;
let pitch = 0;
draw(yaw, pitch);

const canvas = document.querySelector<HTMLCanvasElement>("#skybox")!;
let dragging = false;
let lastX = 0;
let lastY = 0;
canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointerup", () => { dragging = false; });
canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    yaw -= (event.clientX - lastX) * 0.005;
    pitch -= (event.clientY - lastY) * 0.005;
    const limit = Math.PI / 2 - 0.01;
    if (pitch > limit) pitch = limit;
    if (pitch < -limit) pitch = -limit;
    lastX = event.clientX;
    lastY = event.clientY;
    draw(yaw, pitch);
});
