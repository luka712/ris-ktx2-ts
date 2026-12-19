# ris-ktx2 WebGL compact format example

`src/main.ts` converts `public/test-pattern.png` from RGBA8 to the three packed WebGL2 formats and draws each result next to the original with `glUpload`:

1. `R4G4B4A4_UNORM_PACK16` (`RGBA4`)
2. `R5G6B5_UNORM_PACK16` (`RGB565`)
3. `R5G5B5A1_UNORM_PACK16` (`RGB5_A1`)

Each canvas is read back and compared with the packed pixels expanded to 8-bit. The caption shows the size and the largest channel error. `RGB565` has no alpha, so transparent parts of the PNG become opaque black. After setup, the three canvases redraw every animation frame so a frame capture can pick up the draw calls. `main.ts` holds the ris-ktx2 calls; `image.ts` loads the PNG, `gl.ts` holds the shaders, drawing, and readback, and `ui.ts` formats captions. It uses the library source in `../../src`.

Run from the repository root:

```sh
npm install
npm run example:webgl-compact-format
```

`npm run example:webgl-compact-format:build` type-checks and builds it.
