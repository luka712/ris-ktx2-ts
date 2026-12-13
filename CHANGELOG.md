# Changelog

## 0.5.0

### Breaking changes
- `TextureFormatInfo` format methods are renamed to camelCase, for example `astc4x4x3rgba` is now `astc4x4x3Rgba`.
- `TextureFormatInfo.rgba32` is renamed to `rgba8`.

### Added
- `TextureFormatInfo` PVRTC layouts: `pvrtc1Rgb2Bpp`, `pvrtc1Rgb4Bpp`, `pvrtc1Rgba2Bpp`, `pvrtc2Rgba2Bpp`.
- `TextureFormatInfo.rgb8` for 3-byte RGB and BGR formats.
- `transcodeBasis` now supports `ETC1_RGB`, `BC1_RGB`, `ETC`, `BC1_OR_3`, `BC4_R`, `BC5_RG`, `ETC2_EAC_R11` and `ETC2_EAC_RG11`.
- `WebGPUTextureLoader` now supports R8, R8G8, BC1, BC2, BC4, BC5, ETC2 RGB, ETC2 RGB A1, EAC R11 and EAC RG11.
- `TextureFormatInfo.fromVkFormat` now supports `R8`, `R8G8`, `R8G8B8`, `B8G8R8`, BC1, BC2, BC4, BC5, ETC2 RGB, ETC2 RGB A1, EAC R11, EAC RG11 and PVRTC formats.
- `TextureFormatInfo.bc4`, `TextureFormatInfo.bc5`, `TextureFormatInfo.r8`, `TextureFormatInfo.rg8`, `TextureFormatInfo.eacR11` and `TextureFormatInfo.eacRg11` layouts.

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
