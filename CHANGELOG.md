# Changelog

## 0.6.0

### Breaking changes
- `ris-ktx2/ris_ktx2.wasm` replaces `ris-ktx2/libktx.wasm`.
- `TextureFormatInfo`, `getTextureFormatInfo()`, and `IKtx2Factory` are removed. Use `Ktx2Factory` instead of `IKtx2Factory`.
- The remaining interfaces drop the `I` prefix.
- Enum members are `PascalCase`, except in `VkFormat`, `KtxTranscodeFormat`, `KtxAstcBlockDimension`, and the data format descriptor enums.
- `KtxTranscodeFormat.ASTC_4X4_RGBA` is renamed to `ASTC_4x4_RGBA`, and `KtxTranscodeFormat.NO_SELECTION` to `NOSELECTION`.
- `gpuUpload()` returns a non-zero `KtxErrorCode` instead of throwing for unsupported formats, unsupported texture types, or invalid block sizes. It still throws when no device was set or the texture needs transcoding.

### Added
- An opt-in multi-threaded WebAssembly build, `ris-ktx2/ris_ktx2_mt.wasm`, loaded with `initializeAsync({ threaded: true })`. It requires cross-origin isolation (COOP/COEP headers).
- `gpuUpload()` supports 1D textures, 3D textures, and cubemap arrays.
- `baseDepth`, `numDimensions`, and `generateMipmaps` in `KtxTextureCreateInfo`. `create()` accepts any `VkFormat`.
- `KtxDFModel` and `KtxDFPrimaries`, also exported from `ris-ktx2/formats`.
- Texture properties `isCompressed`, `numDimensions`, `colorModel`, `primaries`, `premultipliedAlpha`, `numComponents`, `componentSize`, `elementSize`, `dataSizeUncompressed`, `orientation`, and `generateMipmaps`.
- Video texture properties `isVideo`, `duration`, `timescale`, and `loopcount`.
- Texture methods `getRowPitch()`, `getImageSize()`, and `getData()`.
- `setOetf()` and `setPrimaries()` set the transfer function and color primaries.
- `ktxError` on `KtxWebGLUploadResult` and `KtxWebGPUUploadResult`.

### Changed
- `kvData` updates when `addKVPairString()`, `addKVPairByte()`, or `deleteKVPair()` changes key/value data.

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
