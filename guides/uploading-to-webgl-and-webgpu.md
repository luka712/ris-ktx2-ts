# Uploading to WebGL and WebGPU

Upload uncompressed or block-compressed data, for example after `transcodeBasis` or `compressAstc`. The GPU must support the format.

## WebGL

Pass your WebGL context to `initializeAsync`. `glUpload` creates the texture in that context.

```ts
const gl = canvas.getContext("webgl2")!;
await factory.initializeAsync({ preinitializedWebGLContext: gl });

const texture = await factory.loadAsync("/textures/example.ktx2");
if (texture.needsTranscoding) {
    texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.NONE);
}

const result = texture.glUpload();
if (result.error !== 0) throw new Error(`glUpload failed: ${result.error}`);

// result.target is gl.TEXTURE_2D, gl.TEXTURE_2D_ARRAY, or gl.TEXTURE_CUBE_MAP.
gl.bindTexture(result.target, result.object!);
// One mip level: use a non-mipmap filter, or the texture samples black.
if (texture.numLevels === 1) {
    gl.texParameteri(result.target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
}
texture.delete();
```

## WebGPU

Pass your device to `initializeAsync`. Enable the compression features your formats need when you request the device, for example `texture-compression-bc`, `texture-compression-etc2`, or `texture-compression-astc`.

```ts
await factory.initializeAsync({ preinitializedGPUDevice: device });

const texture = await factory.loadAsync("/textures/example.ktx2");
if (texture.needsTranscoding) {
    texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.NONE);
}

const result = texture.gpuUpload();
if (result.error !== 0) throw new Error(`gpuUpload failed: ${result.error}`);

// result.target is "2d", "2d-array", or "cube".
const gpuTexture = result.object!;
texture.delete();
```

It uploads every mip level of 2D textures, 2D arrays, and cubemaps. Cubemap arrays are not supported.

To set the texture usage, pass `{ textureUsage }`. The default is `TEXTURE_BINDING | COPY_DST`.
