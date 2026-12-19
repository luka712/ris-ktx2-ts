# Texture arrays

A 2D texture array has `numLayers` layers of the same size and format, and `isArray` is `true`.

## Create a texture array

```ts
import { KtxCreateStorage, KtxErrorCode, VkFormat } from "ris-ktx2";

const width = 128;
const height = 128;
const layers: Uint8Array[] = [red, green, blue]; // RGBA8, width * height * 4 bytes each

const texture = factory.create(
    {
        baseWidth: width,
        baseHeight: height,
        vkFormat: VkFormat.R8G8B8A8_SRGB,
        numLayers: layers.length,
        isArray: true,
    },
    KtxCreateStorage.ALLOC_STORAGE,
);

layers.forEach((pixels, layer) => {
    const result = texture.setImageFromMemory(0, layer, 0, pixels);
    if (result !== KtxErrorCode.SUCCESS) {
        throw new Error(`setImageFromMemory failed: ${KtxErrorCode[result]}`);
    }
});

// Optional: compresses every layer.
texture.compressBasis({ uastc: true });

// writeToMemory returns a view into WebAssembly memory. Copy it to keep it.
const view = texture.writeToMemory();
const ktx2File = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();

texture.delete();
```

## Read layers

```ts
const array = factory.createFromBuffer(ktx2File);
array.numLayers; // 3
array.isArray; // true

// After transcodeBasis, if needed.
const layer1 = array.getImage(0, 1, 0).slice();
```

## Upload

`glUpload` creates a `TEXTURE_2D_ARRAY`, and `gpuUpload` creates a 2D texture with one array layer per KTX layer. Sample it with `sampler2DArray` in GLSL or `texture_2d_array` in WGSL. See [Uploading to WebGL and WebGPU](uploading-to-webgl-and-webgpu.md).
