# Ris Ktx2

Browser TypeScript library for loading, creating, encoding, and transcoding KTX2 textures. It wraps the [`ris-ktx2-cpp`](https://github.com/luka712/ris-ktx2-cpp) WebAssembly build of Khronos [`libktx`](https://github.com/KhronosGroup/KTX-Software).

## Features

* Load `.ktx2` files from a URL, a `File`, or bytes in memory
* Create 1D, 2D, 3D, array, and cubemap textures in any `VkFormat`, and convert RGBA8 textures to 16-bit packed formats
* Encode to Basis Universal (ETC1S and UASTC) or ASTC
* Transcode Basis Universal to BCn, ETC/EAC, ASTC 4×4, or uncompressed formats (RGBA32 and 16-bit packed)
* Upload uncompressed and block-compressed (BCn, ETC2/EAC, ASTC) textures to WebGL and WebGPU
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
    const result = texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.None);
    if (result !== KtxErrorCode.Success) {
        throw new Error(`Transcode failed: ${KtxErrorCode[result]}`);
    }
}

// getImage returns a view into WebAssembly memory. Copy it to keep it.
const level0 = texture.getImage(0, 0, 0).slice();

texture.delete();
```

`loadAsync` also accepts a `File`, and `createFromBuffer` takes the bytes of a KTX2 file as any `ArrayBufferView`. Both throw if the fetch fails or the data is not a readable KTX file.

Supported transcode targets cover BCn, ETC/EAC, ASTC 4×4, and uncompressed RGBA32 and 16-bit packed formats, plus `ETC` and `BC1_OR_3`, which pick the RGB or RGBA format depending on whether the texture has alpha. See `KtxTranscodeFormat` for the full list. Other values return `KtxErrorCode.UnsupportedFeature` for now.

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
    KtxCreateStorage.AllocStorage,
);

// RGBA8: 4 bytes per pixel.
texture.setImageFromMemory(0, 0, 0, new Uint8Array(256 * 256 * 4));

// ETC1S: small files, lower quality.
texture.compressBasis({ qualityLevel: 128, compressionLevel: 2 });

// Or UASTC: larger files, higher quality. Usually followed by Zstandard.
// texture.compressBasis({ uastc: true, uastcFlags: KtxUastcFlags.LevelSlower, uastcRDO: true });
// texture.deflateZstd(18);

// writeToMemory also returns a view into WebAssembly memory.
const view = texture.writeToMemory();
const ktx2File = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();

texture.delete();
```

`create` accepts any `VkFormat` (`VkFormat.R8G8B8A8_SRGB` by default), and `baseDepth`, `numDimensions`, and `generateMipmaps` for 1D, 3D, and mipmapped textures.

### Encode ASTC

```ts
import { KtxAstcQualityLevel, KtxAstcBlockDimension } from "ris-ktx2";

// Instead of compressBasis. Defaults: 4×4 blocks, Medium quality.
texture.compressAstc({ blockDimension: KtxAstcBlockDimension.D6x6, qualityLevel: KtxAstcQualityLevel.Thorough });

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

## Guides

- [Getting started](guides/getting-started.md)
- [Texture arrays](guides/texture-arrays.md): create a 2D array KTX2 from per-layer pixels
- [Compact formats](guides/compact-formats.md): create RGBA4444, RGB565, or RGB5_A1 KTX2 files
- [Cubemaps](guides/cubemaps.md)
- [Uploading to WebGL and WebGPU](guides/uploading-to-webgl-and-webgpu.md)

## Examples

Two minimal Vite pages encode a PNG to KTX2, then load, transcode and draw the result:

- [`examples/webgl`](examples/webgl/README.md) draws with WebGL2 using `glUpload`. Run it with `npm run example:webgl`.
- [`examples/webgl-compact-format`](examples/webgl-compact-format/README.md) converts RGBA8 to RGBA4, RGB565, and RGB5_A1, then draws each with `glUpload`. Run it with `npm run example:webgl-compact-format`.
- [`examples/webgpu`](examples/webgpu/README.md) draws with WebGPU using `gpuUpload`. Run it with `npm run example:webgpu`.

[`examples/webgl-skybox`](examples/webgl-skybox/README.md) creates a KTX2 cubemap from six skybox faces and draws it with WebGL2. Run it with `npm run example:webgl-skybox`.

[`examples/webgpu-skybox`](examples/webgpu-skybox/README.md) is the same cubemap flow, drawn with WebGPU using `gpuUpload`. Run it with `npm run example:webgpu-skybox`.


## API

Generated API reference: https://luka712.github.io/ris-ktx2-ts/

Everything is imported from `ris-ktx2`:

* `Ktx2Factory` loads the WebAssembly module and creates or loads textures.
* `Ktx2Texture` is the texture type every factory method returns. Code against this interface. The concrete class is internal.
* `KtxBasisParams`, `KtxAstcParams`, `KtxTextureCreateInfo`, and `ConvertCompactParams` are the options for `compressBasis`, `compressAstc`, `create`, and `convertCompact`.
* `VkFormat`, `KtxTranscodeFormat`, `KtxTranscodeFlags`, `KtxErrorCode`, `KtxCreateStorage`, `KtxUastcFlags`, `KtxAstcBlockDimension`, `KtxAstcQualityLevel`, and `KtxAstcEncoderMode` are the enumerations you pass to these methods.
* `texture.glUpload()` creates a WebGL texture in the context passed to `initializeAsync` and returns a `KtxWebGLUploadResult` (`error` is `0` on success).
* `texture.gpuUpload()` creates a WebGPU texture on the device passed to `initializeAsync` and returns a `KtxWebGPUUploadResult` (`object` is the `GPUTexture`).
* `texture.getRowPitch(level)` and `texture.getImageSize(level)` return the row pitch and image size in bytes, which you need for WebGL and WebGPU uploads (for example `bytesPerRow`).

Things to know:

* Call `delete()` on every texture when you are done with it. Textures live in WebAssembly memory and are not garbage collected.
* `getImage` and `writeToMemory` return views into WebAssembly memory. Copy them with `slice()` before you keep them or delete the texture.
* Methods that return `KtxErrorCode` return the libktx result. Compare it with `KtxErrorCode.Success`. They do not throw; invalid arguments are logged with `console.error` and returned as a `KtxErrorCode`.
* `getImage` throws while `needsTranscoding` is `true`. Call `transcodeBasis` first.
* `width`, `height`, `dataSize`, and `vkFormat` always describe the current data, including after `compressBasis`, `compressAstc`, and `transcodeBasis`.

## Known issues

* The WebAssembly binary is a separate file, `ris_ktx2.wasm`, and is not inlined in `index.js`. The built package ships it as `dist/ris_ktx2.wasm` (also exported as `ris-ktx2/ris_ktx2.wasm`) and fetches it from next to the module with `new URL("./ris_ktx2.wasm", import.meta.url)`, which Vite, webpack and Rollup bundle for you. If your bundler or host cannot do that (esbuild IIFE output, a VS Code webview, a CDN), pass `initializeAsync({ wasmUrl })` or `initializeAsync({ wasmBinary })`. See [WebAssembly file and CSP](#webassembly-file-and-csp).
* `compressAstc` supports only 2D block dimensions (`D4x4` to `D12x12`). The 3D dimensions in `KtxAstcBlockDimension` are not supported yet.

## WebAssembly file and CSP

`initializeAsync` loads `ris_ktx2.wasm` once per JavaScript realm.

```ts
// Default: ris_ktx2.wasm next to the package's module (works with Vite, webpack, Rollup).
await factory.initializeAsync();

// Serve the file yourself (a CDN, a VS Code webview resource URI, a path your bundler does not rewrite).
await factory.initializeAsync({ wasmUrl: "https://cdn.example.com/ris_ktx2.wasm" });

// Or pass the bytes, for example from a worker or a host that already read the file.
await factory.initializeAsync({ wasmBinary: bytes });
```

`wasmUrl` and `wasmBinary` only apply to the call that loads the module; later calls ignore them. In Node the default
`file:` URL is read with `fs` (Node 20.16+ or 22.3+, which have `process.getBuiltinModule`).

When the module cannot find the file next to itself (for example `import.meta.url` is undefined in an IIFE bundle),
`initializeAsync` throws an error that tells you to pass `wasmUrl` or `wasmBinary`.

### Bundler recipes

Each recipe passes the file to `initializeAsync` explicitly, so it does not depend on `import.meta.url`.

**esbuild** (also IIFE output): embed the wasm in the bundle with the `binary` loader and the `ris-ktx2/ris_ktx2.wasm` export.
Set a `--target` of `es2022` or older, because esbuild's newest default target emits `Uint8Array.fromBase64`, which
older runtimes lack.

```sh
esbuild main.ts --bundle --format=iife --target=es2022 --loader:.wasm=binary --outfile=out.js
```

```ts
import { Ktx2Factory } from "ris-ktx2";
import wasmBinary from "ris-ktx2/ris_ktx2.wasm"; // a Uint8Array, embedded by the loader

const factory = new Ktx2Factory();
await factory.initializeAsync({ wasmBinary });
```

**Vite**: `?url` gives the URL of the emitted file.

```ts
import wasmUrl from "ris-ktx2/ris_ktx2.wasm?url";

await factory.initializeAsync({ wasmUrl });
```

**webpack 5**: emit the file as an asset and use its URL.

```js
// webpack.config.js
module.exports = { module: { rules: [{ test: /ris_ktx2\.wasm$/, type: "asset/resource" }] } };
```

```ts
import wasmUrl from "ris-ktx2/ris_ktx2.wasm";

await factory.initializeAsync({ wasmUrl });
```

**VS Code webview**: ship `ris_ktx2.wasm` with your extension, turn its path into a webview URI in the extension host, and
pass that to the webview script.

```ts
// extension host
const wasmUri = webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, "dist", "ris_ktx2.wasm"));
```

```ts
// webview script, with wasmUri passed in by the extension host
await factory.initializeAsync({ wasmUrl: wasmUri.toString() });
```

Add the URI's origin (`webview.cspSource`) to `connect-src` in the webview's Content Security Policy.

### Content Security Policy

`ris_ktx2` is built without dynamic code evaluation (`-sDYNAMIC_EXECUTION=0`), so the package never calls `eval` or
`new Function` and a page does not need `'unsafe-eval'`. A page that loads this package needs:

```
script-src 'wasm-unsafe-eval' ...;   # compiling the WebAssembly (or 'unsafe-eval', which also allows it)
connect-src <origin of ris_ktx2.wasm>; # the fetch of the wasm file; not needed with wasmBinary
```

The glue is the ES module `ris_ktx2.mjs` (or `ris_ktx2_mt.mjs`), shipped together with the wasm file in the
[`ris-ktx2-cpp` releases](https://github.com/luka712/ris-ktx2-cpp/releases); see [`CONTRIBUTING.md`](CONTRIBUTING.md#updating-the-webassembly-build).

### Multi-threaded build

For faster multi-threaded Basis and ASTC encoding, load the multi-threaded build (`ris_ktx2_mt.wasm`, exported as `ris-ktx2/ris_ktx2_mt.wasm`):

```ts
await factory.initializeAsync({ threaded: true });
```

It uses `SharedArrayBuffer`, so the page must be cross-origin isolated. Send these response headers:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

`threaded` only applies to the call that loads the module, like `wasmUrl`.

## KTX2

[KTX2](https://registry.khronos.org/KTX/specs/2.0/ktxspec.v2.html) is a Khronos container for GPU textures. It can hold GPU block formats such as ASTC, BCn, and ETC2, or Basis Universal data that is transcoded at load time to a format the GPU supports.

## Development

```sh
npm install
npm run build   # tsc and the Vite library build into dist/ (index.js, ris_ktx2.wasm, ris_ktx2_mt.wasm)
npm test        # Vitest
npm run docs    # TypeDoc docs into docs/
npm run clean   # remove dist/
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for branches, versioning, and releases.

## Planned

* BC7 compression
* HDR textures
* 3D ASTC block sizes

## Support

If you find this library useful, you can support its development on [Buy Me a Coffee](https://buymeacoffee.com/lerkapic).

## License

MIT © 2026 Luka Erkapic.

`ris_ktx2.mjs`, `ris_ktx2.wasm`, `ris_ktx2_mt.mjs`, and `ris_ktx2_mt.wasm` are built from `ris-ktx2-cpp` and Khronos KTX-Software, which is licensed under the Apache License 2.0. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for third-party attribution.
