# ris-ktx2 WebGPU skybox example

The same flow as the [WebGL skybox example](../webgl-skybox/README.md), drawn with WebGPU. `src/main.ts` builds a KTX2 cubemap from six skybox faces and draws it with `gpuUpload`:

1. Load `px.jpg`, `nx.jpg`, `py.jpg`, `ny.jpg`, `pz.jpg`, and `nz.jpg` (KTX face order +X, −X, +Y, −Y, +Z, −Z) from [`examples/webgl-skybox/public`](../webgl-skybox/public) and downscale each face to 512×512.
2. `create` a texture with `numFaces: 6` and `isCubemap: true`, and fill each face with `setImageFromMemory`.
3. Encode to Basis Universal UASTC at the fastest level (no RDO), write KTX2 bytes, load them back, transcode to BC7, ASTC 4x4, or ETC2 (whichever the device supports, else RGBA32), and `gpuUpload`.
4. Sample the cubemap as a `texture_cube` skybox. Drag to look around.

The KTX2 size and transcode target are shown in KB. `main.ts` holds the ris-ktx2 calls; `image.ts` loads the faces, `gpu.ts` holds the WGSL shader, camera, and drawing, and `ui.ts` formats captions. It uses the library source in `../../src`. The page needs a browser with WebGPU.

## Skybox source

The faces come from [Venice Sunset](https://polyhaven.com/a/venice_sunset) by Poly Haven, licensed [CC0](https://polyhaven.com/license). See the [WebGL skybox README](../webgl-skybox/README.md) for the download URL and how the cubemap faces were made.

Run from the repository root:

```sh
npm install
npm run example:webgpu-skybox
```

`npm run example:webgpu-skybox:build` type-checks and builds it.
