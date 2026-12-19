# Compact formats

Compact formats store each pixel in 2 bytes:

- `VkFormat.R4G4B4A4_UNORM_PACK16`: 4 bits per channel
- `VkFormat.R5G6B5_UNORM_PACK16`: 5-bit red and blue, 6-bit green, no alpha
- `VkFormat.R5G5B5A1_UNORM_PACK16`: 5-bit RGB, 1-bit alpha

They upload with `glUpload` only. WebGPU has no 16-bit packed formats.

## Create a compact KTX2 file

Create an RGBA8 texture, fill it, then call `convertCompact`. Every level, layer, and face is converted.

```ts
import { KtxCreateStorage, KtxErrorCode, VkFormat } from "ris-ktx2";

const texture = factory.create(
    { baseWidth: 256, baseHeight: 256, vkFormat: VkFormat.R8G8B8A8_UNORM },
    KtxCreateStorage.ALLOC_STORAGE,
);
texture.setImageFromMemory(0, 0, 0, rgbaPixels); // 256 * 256 * 4 bytes

const result = texture.convertCompact({ vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16 });
if (result !== KtxErrorCode.SUCCESS) {
    throw new Error(`convertCompact failed: ${KtxErrorCode[result]}`);
}

texture.vkFormat; // VkFormat.R4G4B4A4_UNORM_PACK16
texture.typeSize; // 2

const view = texture.writeToMemory();
const ktx2File = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();

texture.delete();
```

An sRGB source becomes the matching linear format, because Vulkan has no sRGB packed formats.

## Transcode Basis Universal to a compact format

Basis textures can be transcoded straight to `RGBA4444`, `RGB565`, or `BGR565`:

```ts
import { KtxTranscodeFlags, KtxTranscodeFormat } from "ris-ktx2";

const texture = await factory.loadAsync("/textures/example.ktx2");
texture.transcodeBasis(KtxTranscodeFormat.RGBA4444, KtxTranscodeFlags.NONE);
texture.vkFormat; // VkFormat.R4G4B4A4_UNORM_PACK16
```

See [`examples/webgl-compact-format`](../examples/webgl-compact-format/README.md) for a page that draws each format with WebGL2.
