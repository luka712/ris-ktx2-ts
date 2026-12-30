# Cubemaps

A cubemap has six faces in KTX order: +X, -X, +Y, -Y, +Z, -Z. `isCubemap` is `true` and `numFaces` is `6`.

## Create a cubemap

```ts
const cube = factory.create({
    baseWidth: 512,
    baseHeight: 512,
    numFaces: 6,
    isCubemap: true,
});

// faces: six RGBA8 arrays, 512 * 512 * 4 bytes each, in KTX order.
faces.forEach((pixels, face) => cube.setImageFromMemory(0, 0, face, pixels));

cube.compressBasis({ uastc: true });
const view = cube.writeToMemory();
const ktx2File = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
cube.delete();
```

## Load and read faces

```ts
const texture = await factory.loadAsync("/textures/cubemap.ktx2");
if (texture.isCubemap) {
    if (texture.needsTranscoding) {
        texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None);
    }
    for (let face = 0; face < texture.numFaces; face++) {
        const pixels = texture.getImage(0, 0, face).slice();
    }
}
texture.delete();
```

## Upload

- WebGL: `glUpload()` creates a `TEXTURE_CUBE_MAP` texture.
- WebGPU: `gpuUpload()` creates a cube texture, or a cube array texture (`"cube-array"`) for a cubemap array.

The skybox examples in `examples/webgl-skybox` and `examples/webgpu-skybox` show the full flow.
