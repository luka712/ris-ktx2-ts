# Ris Ktx2

Browser TypeScript library for loading, creating, encoding, and transcoding KTX2 textures. It wraps the Khronos [`libktx`](https://github.com/KhronosGroup/KTX-Software) WebAssembly build.

## Features

* Load `.ktx2` files from a URL, a `File`, or bytes in memory
* Create 2D, 2D array, and cubemap RGBA8 textures
* Encode to Basis Universal (ETC1S and UASTC) or ASTC
* Transcode Basis Universal to BC7, BC3, ETC2 RGBA, ASTC 4×4, or RGBA32
* Upload textures to WebGL and WebGPU
* Write KTX2 files to memory, with optional zlib or Zstandard supercompression

## Install

```sh
npm install ris-ktx2
```

## Usage

### Initialize

Create a `Ktx2Factory` and wait for `initializeAsync` before calling anything else. It loads the WebAssembly module once per page.

```ts
import { Ktx2Factory } from "ris-ktx2";

const factory = new Ktx2Factory();

// Pass your WebGL context if you plan to call glUpload. Otherwise call initializeAsync() with no arguments.
const gl = canvas.getContext("webgl2")!;
await factory.initializeAsync({ preinitializedWebGLContext: gl });
```

The examples below use this `factory`.

### Load and transcode a texture

```ts
import { KtxErrorCode, KtxTranscodeFlags, KtxTranscodeFormat } from "ris-ktx2";

const texture = await factory.loadAsync("/textures/example.ktx2");

if (texture.needsTranscoding) {
    const result = texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.NONE);
    if (result !== KtxErrorCode.SUCCESS) {
        throw new Error(`Transcode failed: ${KtxErrorCode[result]}`);
    }
}

// getImage returns a view into WebAssembly memory. Copy it to keep it.
const level0 = texture.getImage(0, 0, 0).slice();

texture.delete();
```

`loadAsync` also accepts a `File`, and `createFromBuffer` takes the bytes of a KTX2 file as any `ArrayBufferView`. Both throw if the fetch fails or the data is not a readable KTX file.

Supported transcode targets are `BC7_RGBA`, `BC3_RGBA`, `ETC2_RGBA`, `ASTC_4X4_RGBA`, and `RGBA32`. Other `KtxTranscodeFormat` values throw for now but will be supported in future releases.

### Create and encode a texture

```ts
import { KtxCreateStorage, KtxUastcFlags, VkFormat } from "ris-ktx2";

const texture = factory.create(
    {
        baseWidth: 256,
        baseHeight: 256,
        vkFormat: VkFormat.R8G8B8A8_SRGB,
        numLevels: 1,
    },
    KtxCreateStorage.ALLOC_STORAGE,
);

// RGBA8: 4 bytes per pixel.
texture.setImageFromMemory(0, 0, 0, new Uint8Array(256 * 256 * 4));

// ETC1S: small files, lower quality.
texture.compressBasis({ qualityLevel: 128, compressionLevel: 2 });

// Or UASTC: larger files, higher quality. Usually followed by Zstandard.
// texture.compressBasis({ uastc: true, uastcFlags: KtxUastcFlags.LEVEL_SLOWER, uastcRDO: true });
// texture.deflateZstd(18);

// writeToMemory also returns a view into WebAssembly memory.
const view = texture.writeToMemory();
const ktx2File = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();

texture.delete();
```

`create` supports `VkFormat.R8G8B8A8_SRGB` (the default) and `VkFormat.R8G8B8A8_UNORM`.

### Encode ASTC

```ts
import { KtxAstcQualityLevel, KtxAstcBlockDimension } from "ris-ktx2";

// Instead of compressBasis. Defaults: 4×4 blocks, MEDIUM quality.
texture.compressAstc({ blockDimension: KtxAstcBlockDimension.D6x6, qualityLevel: KtxAstcQualityLevel.THOROUGH });

texture.vkFormat; // VkFormat.ASTC_6X6_SRGB_BLOCK, ready to upload without transcoding
```

### Upload to WebGL

Requires the factory to be initialized with `preinitializedWebGLContext` (see [Initialize](#initialize)).

```ts
// After transcodeBasis or compressAstc. The GPU must support the format.
const result = texture.glUpload();
if (result.error !== 0) throw new Error(`glUpload failed: ${result.error}`);

gl.bindTexture(result.target, result.object!);
// One mip level: use a non-mipmap filter (or generate mipmaps), or the texture samples black.
gl.texParameteri(result.target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
```

## Examples

Two minimal Vite pages encode a PNG to KTX2, then load, transcode and draw the result:

- [`examples/webgl`](examples/webgl/README.md) draws with WebGL2 using `glUpload`. Run it with `npm run example:webgl`.
- [`examples/webgpu`](examples/webgpu/README.md) draws with WebGPU using `gpuUpload`. Run it with `npm run example:webgpu`.

[`examples/webgl-skybox`](examples/webgl-skybox/README.md) creates a KTX2 cubemap from six skybox faces and draws it with WebGL2. Run it with `npm run example:webgl-skybox`.

[`examples/webgpu-skybox`](examples/webgpu-skybox/README.md) is the same cubemap flow, drawn with WebGPU using `gpuUpload`. Run it with `npm run example:webgpu-skybox`.


## API

Generated API reference: https://luka712.github.io/ris-ktx2-ts/

Everything is imported from `ris-ktx2`:

* `Ktx2Factory` loads the WebAssembly module and creates or loads textures. It implements `IKtx2Factory`.
* `IKtx2Texture` is the texture type every factory method returns. Code against this interface. The concrete class is internal.
* `IKtxBasisParams`, `IKtxAstcParams`, and `IKtxTextureCreateInfo` are the options for `compressBasis`, `compressAstc`, and `create`.
* `VkFormat`, `KtxTranscodeFormat`, `KtxTranscodeFlags`, `KtxErrorCode`, `KtxCreateStorage`, `KtxUastcFlags`, `KtxAstcBlockDimension`, `KtxAstcQualityLevel`, and `KtxAstcEncoderMode` are the enumerations you pass to these methods.
* `texture.glUpload()` creates a WebGL texture in the context passed to `initializeAsync` and returns an `IKtxUploadResult` (`error` is `0` on success).
* `texture.getTextureFormatInfo(texture.vkFormat)` returns a `TextureFormatInfo` with the block size and bytes per block, which you need for WebGL and WebGPU uploads (for example `bytesPerRow`).

Things to know:

* Call `delete()` on every texture when you are done with it. Textures live in WebAssembly memory and are not garbage collected.
* `getImage` and `writeToMemory` return views into WebAssembly memory. Copy them with `slice()` before you keep them or delete the texture.
* Methods that return `KtxErrorCode` return the libktx result. Compare it with `KtxErrorCode.SUCCESS`.
* `getImage` throws while `needsTranscoding` is `true`. Call `transcodeBasis` first.
* `width`, `height`, `dataSize`, and `vkFormat` always describe the current data, including after `compressBasis`, `compressAstc`, and `transcodeBasis`.

## Known issues

* The WebAssembly binary is a separate file, `libktx.wasm`, and is no longer inlined in `index.js`. The built package ships it as `dist/libktx.wasm` (also exported as `ris-ktx2/libktx.wasm`) and fetches it from next to the module with `new URL("./libktx.wasm", import.meta.url)`, which Vite, webpack and Rollup bundle for you. If your bundler or host cannot do that (esbuild IIFE output, a VS Code webview, a CDN), pass `initializeAsync({ wasmUrl })` or `initializeAsync({ wasmBinary })`. See [WebAssembly file and CSP](#webassembly-file-and-csp).
* libktx's Embind layer still creates its binding functions with `new Function`, so a page with a Content Security Policy must allow `'unsafe-eval'` in `script-src` (this goes away when libktx is rebuilt with `-sDYNAMIC_EXECUTION=0`), `'wasm-unsafe-eval'` (or `'unsafe-eval'`) for WebAssembly compilation, and the origin of `libktx.wasm` in `connect-src`. `data:` is no longer needed.
* `compressAstc` supports only 2D block dimensions (`D4x4` to `D12x12`). The 3D dimensions in `KtxAstcBlockDimension` are not supported yet.

## WebAssembly file and CSP

`initializeAsync` loads `libktx.wasm` once per JavaScript realm.

```ts
// Default: libktx.wasm next to the package's module (works with Vite, webpack, Rollup).
await factory.initializeAsync();

// Serve the file yourself (a CDN, a VS Code webview resource URI, a path your bundler does not rewrite).
import wasmUrl from "ris-ktx2/libktx.wasm?url"; // Vite; or any URL string
await factory.initializeAsync({ wasmUrl });

// Or pass the bytes, for example from a worker or a host that already read the file.
await factory.initializeAsync({ wasmBinary: bytes });
```

`wasmUrl` and `wasmBinary` only apply to the call that loads the module; later calls ignore them. In Node the default
`file:` URL is read with `fs` (Node 20.16+ or 22.3+, which have `process.getBuiltinModule`).

Content Security Policy for a page that loads this package:

```
script-src 'unsafe-eval' 'wasm-unsafe-eval' ...;   # Embind's new Function + WebAssembly compilation
connect-src <origin of libktx.wasm>;                # the fetch of the wasm file
```

The glue is the ES module `libktx.mjs`, generated from the prebuilt `libktx.js` by `scripts/make-libktx-module.mjs`
(`npm run build:glue`; `libktx.js` itself is untouched). The old build evaluated the glue source with `new Function`; that
is gone. What remains of `unsafe-eval` comes from inside libktx and needs a rebuild of libktx to remove.

## KTX2

[KTX2](https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html) is a Khronos container for GPU textures. It can hold GPU block formats such as ASTC, BCn, and ETC2, or Basis Universal data that is transcoded at load time to a format the GPU supports.

## Development

```sh
npm install
npm run build   # generate libktx.mjs, tsc, and the Vite library build into dist/ (index.js, libktx.wasm)
npm test        # Vitest
npm run docs    # TypeDoc API reference into docs/api/
npm run clean   # remove dist/
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for branches, versioning, and releases.

## Planned

* BC7 compression
* HDR textures
* 3D ASTC block sizes

## License

MIT © 2026 Luka Erkapic.

`libktx.js` and `libktx.wasm` are redistributed from Khronos KTX-Software under the Apache License 2.0. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for third-party attribution.
