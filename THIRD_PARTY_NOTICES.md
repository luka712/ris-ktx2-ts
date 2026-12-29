# Third-party notices

The `ris-ktx2` TypeScript source is written for this repository and distributed under the MIT License (see `LICENSE`). Copyright (c) 2026 Luka Erkapic.

This package ships the `ris-ktx2-cpp` WebAssembly builds, single-threaded (`ris_ktx2.mjs` and `ris_ktx2.wasm`) and multi-threaded (`ris_ktx2_mt.mjs` and `ris_ktx2_mt.wasm`), taken from the [`ris-ktx2-cpp` `v0.2.0` release](https://github.com/luka712/ris-ktx2-cpp/releases/tag/v0.2.0) (`ris_ktx2-v0.2.0-wasm.tar.gz`). They are compiled from [`ris-ktx2-cpp`](https://github.com/luka712/ris-ktx2-cpp) and Khronos [KTX-Software](https://github.com/KhronosGroup/KTX-Software) (libktx) with Emscripten 7.0.5. The build uses `-sDYNAMIC_EXECUTION=0`, which keeps the JavaScript glue from using `new Function`. The built `dist/` bundle includes the glue (as JavaScript chunks) and the wasm files (as separate files, `dist/ris_ktx2.wasm` and `dist/ris_ktx2_mt.wasm`). The Apache License 2.0 text is included at `LICENSES/Apache-2.0.txt`, and the BSD 3-Clause text at `LICENSES/BSD-3-Clause.txt`.

The names and numeric values of `KtxTranscodeFormat`, `KtxTranscodeFlags`, `KtxUastcFlags`, `KtxCreateStorage`, and `KtxErrorCode`, and the field names of `KtxBasisParams`, follow the public libktx API.

## Khronos KTX-Software / libktx

Copyright 2010-2024 The Khronos Group Inc. and contributors.

SPDX-License-Identifier: Apache-2.0

`ris_ktx2.mjs`, `ris_ktx2.wasm`, `ris_ktx2_mt.mjs`, and `ris_ktx2_mt.wasm` include the Emscripten/WebAssembly build of libktx from KTX-Software:

https://github.com/KhronosGroup/KTX-Software

Upstream license overview (v4.4.2): https://github.com/KhronosGroup/KTX-Software/blob/v4.4.2/LICENSE.md

KTX-Software bundles other projects, including basis_universal. Those C/C++ sources are not redistributed as source in this package; they are compiled into the shipped WebAssembly binary.

## Basis Universal

Copyright Binomial LLC.

SPDX-License-Identifier: Apache-2.0

UASTC and ETC1S codecs used by libktx originate in the Basis Universal project:

https://github.com/BinomialLLC/basis_universal

## ARM astc-encoder

SPDX-License-Identifier: Apache-2.0

ASTC compression in libktx uses the ARM astc-encoder, which is compiled into the shipped WebAssembly binaries.

## Zstandard (zstd)

Copyright (c) Meta Platforms, Inc. and affiliates. All rights reserved.

SPDX-License-Identifier: BSD-3-Clause

Zstandard supercompression in libktx uses zstd, which is compiled into the shipped WebAssembly binaries. zstd is dual-licensed BSD-3-Clause or GPLv2; it is used here under the BSD 3-Clause terms (see `LICENSES/BSD-3-Clause.txt`).

https://github.com/facebook/zstd

## emdawnwebgpu (Dawn)

Copyright 2017-2025 The Dawn & Tint Authors

SPDX-License-Identifier: BSD-3-Clause

WebGPU upload in the WebAssembly builds uses Emscripten's emdawnwebgpu port (`--use-port=emdawnwebgpu`), which implements `webgpu.h` on the browser WebGPU API. Its code is compiled into the shipped WebAssembly binaries and JavaScript glue. Some of its files are under Emscripten's license (MIT and University of Illinois/NCSA Open Source License). See `LICENSES/BSD-3-Clause.txt`.

https://dawn.googlesource.com/dawn

## Vulkan `VkFormat`

Copyright 2015-2026 The Khronos Group Inc.

SPDX-License-Identifier: Apache-2.0 OR MIT

`VkFormat` enumerator names and numeric values in this package match the Vulkan `VkFormat` enumeration in Vulkan-Headers:

https://github.com/KhronosGroup/Vulkan-Headers

Vulkan-Headers are dual-licensed Apache-2.0 OR MIT. This package is distributed under the MIT License.

## Development dependencies

`vite` (MIT), `vite-plugin-dts` (MIT), `vitest` (MIT), `typedoc` (MIT), and `@typescript/typescript6` (Apache-2.0) are used to build, test, and document this package. They are not shipped in the published package. Their licenses are recorded in `package-lock.json`.
