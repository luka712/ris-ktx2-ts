# Changelog

## 0.6.0

### Breaking changes
- The WebAssembly runtime is now built from `ris-ktx2-cpp`. `ris-ktx2/ris_ktx2.wasm` replaces `ris-ktx2/libktx.wasm`.
- `TextureFormatInfo` and `getTextureFormatInfo()` are removed.
- TypeScript naming conventions are adopted. Interfaces drop the `I` prefix, for example `IKtx2Texture` is now `Ktx2Texture` and `IKtxAstcParams` is now `KtxAstcParams`. Enumeration members are `PascalCase`, for example `KtxErrorCode.Success`. Format and data format enumerations use the libktx names, for example `KtxTranscodeFormat.BC1_OR_3` and `KtxDFTransfer.SRGB`.
- `gpuUpload()` returns a non-zero `error` instead of throwing for unsupported formats or block sizes, like `glUpload()`.

### Added
- An opt-in multi-threaded WebAssembly build, `ris-ktx2/ris_ktx2_mt.wasm`, loaded with `initializeAsync({ threaded: true })`. It needs cross-origin isolation (COOP/COEP headers).
- `glUpload()` and `gpuUpload()` use the native WebAssembly uploads. `gpuUpload()` also supports the `1d`, `3d`, and `cube-array` targets.
- `baseDepth`, `numDimensions`, and `generateMipmaps` in `KtxTextureCreateInfo`. `create()` accepts any `VkFormat`.
- `KtxDFModel` and `KtxDFPrimaries`.
- Texture properties `isCompressed`, `numDimensions`, `colorModel`, `primaries`, `premultipliedAlpha`, and `numComponents`, and methods `getRowPitch(level)` and `getImageSize(level)`.

### Changed
- `kvData` is updated by `addKVPairString`, `addKVPairByte`, and `deleteKVPair`.

## 0.5.0

### Breaking changes
- `TextureFormatInfo` format methods are renamed to camelCase, for example `astc4x4x3rgba` is now `astc4x4x3Rgba`.
- `TextureFormatInfo.rgba32` is renamed to `rgba8`.
- The `TextureFormatInfo` constructor takes a `channels` argument.
- Methods that return `KtxErrorCode` no longer throw. Invalid arguments and unknown libktx results are logged with `console.error` and returned as a `KtxErrorCode`.
- `IKtxUploadResult` is renamed to `IKtxWebGLUploadResult`.
- `gpuUpload` returns an `IKtxWebGPUUploadResult`. The created `GPUTexture` is `result.object`.
- `GPUUploadParams` is renamed to `IGPUUploadParams`.
- `WebGPUTextureLoader` is no longer exported. Use `texture.gpuUpload` instead.

### Added
- `transcodeBasis` supports more targets: BC1, BC4, BC5, ETC1, EAC R11/RG11, `ETC`, `BC1_OR_3`, and the 16-bit packed `RGB565`, `BGR565` and `RGBA4444`.
- `glUpload` and `gpuUpload` support R8, R8G8, BC1, BC2, BC4, BC5, ETC2 RGB, ETC2 RGB A1 and EAC.
- `convertCompact` converts RGBA8 textures to the 16-bit packed RGBA4444, RGB565 and RGB5A1 formats.
- `TextureFormatInfo.channels`, the number of channels per pixel.
- `TextureFormatInfo` layouts and `fromVkFormat` support for the new formats: 8-bit R, RG and RGB, BCn, ETC2/EAC, 16-bit packed and PVRTC.
- Guides for texture arrays and compact formats.

### Changed
- A Content Security Policy no longer needs `'unsafe-eval'`; `'wasm-unsafe-eval'` is enough.

## 0.4.0

### Breaking changes
- `width` and `height` are renamed to `baseWidth` and `baseHeight`, as in libktx.

### Added
- `isCubemap` and `numFaces` texture properties.
- WebGPU now supports cubemap textures. Cubemap arrays throw.
- `baseDepth` and `typeSize` texture properties.
- `getLevelSize(level)` and `getImageOffset(level, layer, faceSlice)`.
- `levelIndex`, `dfd`, `supercompressionGlobalData` and `kvData` texture properties, read from the file.
- Key/value methods `addKVPairString`, `addKVPairByte`, `deleteKVPair`, `findKeyValue` and `findKeyValueBytes`.
- `initializeAsync({ wasmUrl })` and `initializeAsync({ wasmBinary })` to load `libktx.wasm` from a URL you choose or from bytes you already have.
- `ris-ktx2/libktx.wasm` export for the wasm file.

### Changed
- `libktx.wasm` is a separate file instead of being inlined, so `dist/index.js` shrinks from about 2.4 MB to 67 KB. By default it is loaded from next to the module, so make sure your bundler or server serves it.
- A Content Security Policy no longer needs `data:` in `connect-src`; it needs the origin of `libktx.wasm` instead. `'unsafe-eval'` is still required.

## 0.3.0

### Added
- WebGPU upload with `gpuUpload`, for 2D textures and 2D texture arrays. Pass your device with `initializeAsync({ preinitializedGPUDevice: device })`.
- `numLayers` texture property, and `numLayers` in `create` for 2D texture arrays.

## 0.2.0

### Breaking changes
- `KtxTranscodeFormat` members drop the `KTX_TTF_` prefix, for example `KTX_TTF_BC7_RGBA` is now `BC7_RGBA`.
- `compressAstc` now takes an optional `IKtxAstcParams` object instead of a quality number.
- `createKtxModuleAsync` is no longer exported. Use `Ktx2Factory.initializeAsync`.

### Added
- ASTC encoding with `compressAstc` (2D block sizes) and decoding with `decodeAstc`.
- WebGL upload with `glUpload`. Pass your context with `initializeAsync({ preinitializedWebGLContext: gl })`.
- `supercompressionScheme` and `oetf` texture properties.
- `TextureFormatInfo` for all ASTC block sizes and PVRTC 4bpp.

## 0.1.0

First public release.

### Added
- `Ktx2Factory`, which implements `IKtx2Factory`: `initializeAsync`, `loadAsync`, `create`, and `createFromBuffer`.
- `IKtx2Texture`, returned by every factory method: dimensions, mip level count, Basis Universal encoding (ETC1S, and UASTC with level and hint flags, plus `normalMap`, `inputSwizzle`, and `threadCount`), transcoding to BC7, BC3, ETC2 RGBA, ASTC 4×4, and RGBA32, image get and set, zlib and Zstandard supercompression, copy, write to memory, and `getTextureFormatInfo(vkFormat)` for the block layout of a `VkFormat`.
- Interfaces, enumerations, and `TextureFormatInfo` ship in this package. The separate `ris-ktx2-api` package is no longer needed.
- Khronos `libktx.js` and `libktx.wasm` for browser use. The built package inlines the wasm binary.
- TypeDoc API reference: https://luka712.github.io/ris-ktx2-ts/
- npm publishing. Pushes to `development` publish `<version>-dev.<run number>` on the `next` dist-tag without committing the version change. Pushes to `main` publish `<version>` on `latest` when that version is not already on npm, then create the git tag `v<version>` and a GitHub release.

### Known limitations
- `compressAstc` is not implemented and always throws. ASTC 4×4 is available only as a Basis Universal transcode target.
- `transcodeBasis` supports five targets: BC7, BC3, ETC2 RGBA, ASTC 4×4, and RGBA32.
- KTX1 files load and can be read, but encoding, transcoding, and deflate need KTX2.
- `create` supports only `R8G8B8A8_SRGB` and `R8G8B8A8_UNORM`.
