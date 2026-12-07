# ris-ktx2 WebGL skybox example

`src/main.ts` builds a KTX2 cubemap from six skybox faces and draws it with WebGL2:

1. Load `public/px.jpg`, `nx.jpg`, `py.jpg`, `ny.jpg`, `pz.jpg`, and `nz.jpg` (KTX face order +X, −X, +Y, −Y, +Z, −Z) and downscale each face to 512×512.
2. `create` a texture with `numFaces: 6` and `isCubemap: true`, and fill each face with `setImageFromMemory`.
3. Encode to Basis Universal UASTC at the fastest level (no RDO), write KTX2 bytes, load them back, transcode to BC7, ASTC 4x4, or ETC2 (whichever the GPU supports, else RGBA32), and `glUpload` (libktx creates a `TEXTURE_CUBE_MAP`).
4. Sample the cubemap as a skybox. Drag to look around.

The KTX2 size and transcode target are shown in KB. `main.ts` holds the ris-ktx2 calls; `image.ts` loads the faces, `gl.ts` holds the shaders, camera, and drawing, and `ui.ts` formats captions. It uses the library source in `../../src`.

## Skybox source

The faces come from [Venice Sunset](https://polyhaven.com/a/venice_sunset) by Poly Haven, licensed [CC0](https://polyhaven.com/license).

The official tonemapped JPEG was downloaded from:

https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/venice_sunset.jpg

It was converted to 1024×1024 cubemap faces with ffmpeg's `v360` filter (`equirect` → `c6x1`, face order `rludfb` = +X, −X, +Y, −Y, +Z, −Z).

Run from the repository root:

```sh
npm install
npm run example:webgl-skybox
```

`npm run example:webgl-skybox:build` type-checks and builds it.
