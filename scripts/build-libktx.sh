#!/usr/bin/env bash
# Rebuilds libktx.js and libktx.wasm from Khronos KTX-Software and puts them in the repository root, where they are
# committed and published. Run it with `npm run build:libktx`, which also regenerates libktx.mjs afterwards.
#
# Why we rebuild instead of using Khronos' release zip:
#   Khronos' prebuilt libktx.js uses Emscripten's default `-sDYNAMIC_EXECUTION=1`. Embind then creates its binding
#   functions with `new Function(...)`, so any page with a Content Security Policy had to allow `'unsafe-eval'` in
#   `script-src`. We link with `-sDYNAMIC_EXECUTION=0`, which makes Embind use plain closures instead. The glue then
#   contains no `new Function` and no `eval`, and the CSP only needs `'wasm-unsafe-eval'` (to compile the WebAssembly)
#   and the origin of libktx.wasm in `connect-src`. `tests/no-eval.test.ts` fails if either call comes back.
#
# What this build changes and what it does not:
#   - The wasm binary is byte-identical to a build without the flag, so behaviour and wasm size are unchanged.
#   - Embind calls use the generic (not code-generated) invokers. In a Node benchmark `getImage` took about 0.26 us
#     per call instead of 0.12 us. That is irrelevant next to the work libktx does.
#   - No source patch is applied: the build uses the stock KTX-Software tag, so anyone can reproduce it.
#
# Why `-sEMBIND_AOT=1` is NOT used:
#   AOT generates Embind's specialised invokers at build time, which would restore the original call speed without
#   `eval`. It does not build on stock KTX-Software v4.4.2: interface/js_binding/ktx_wrapper.cpp registers five
#   properties (textureCreateInfo.vkFormat, astcParams.blockDimension / mode / qualityLevel and
#   basisParams.uastcFlags) whose getter returns a `uint32_t` while the setter takes an enum. Emscripten's AOT type
#   pass rejects that ("Mismatched getter and setter types are not supported."). Fixing it needs a source patch
#   (`static_cast<EnumType>(...)` in each getter, which also makes those getters return enum objects instead of
#   numbers). The speed gain is negligible, so we skip AOT and the patch. See CONTRIBUTING.md, "Rebuilding libktx".
#
# Versions this was verified with:
#   KTX-Software v4.4.2 (the tag the committed files were built from) and Emscripten 4.0.2.
#   Newer Emscripten (7.0.5 was tried) needs C++17 for Embind, which KTX-Software v4.4.2 does not set, and its glue
#   contains the string "node:fs", which the browser-build check in vite.config.ts rejects. Use 4.0.2.
#
# Environment variables:
#   EMSDK              emsdk checkout to use (default /datadisk/_KDE/emsdk). It must have Emscripten activated.
#   KTX_SOFTWARE_TAG   KTX-Software tag to build (default v4.4.2).
#   EXPECTED_EMSCRIPTEN  Emscripten version this script insists on (default 4.0.2). Set it to "any" to skip the check.
#
# Requirements: git, cmake, ninja and an emsdk. Output of the intermediate steps goes to .libktx-build/ (git-ignored).
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
emsdk="${EMSDK:-/datadisk/_KDE/emsdk}"
tag="${KTX_SOFTWARE_TAG:-v4.4.2}"
expected_emscripten="${EXPECTED_EMSCRIPTEN:-4.0.2}"
work="$root/.libktx-build"

if [ ! -f "$emsdk/emsdk_env.sh" ]; then
    echo "build-libktx: no emsdk at '$emsdk'. Set EMSDK to your emsdk checkout." >&2
    exit 1
fi
# emsdk_env.sh reads variables that may be unset.
set +u
# shellcheck disable=SC1091
source "$emsdk/emsdk_env.sh" > /dev/null
set -u

emscripten_version="$(emcc --version | head -n 1 | sed -E 's/.* ([0-9]+\.[0-9]+\.[0-9]+) .*/\1/')"
if [ "$expected_emscripten" != "any" ] && [ "$emscripten_version" != "$expected_emscripten" ]; then
    echo "build-libktx: Emscripten $emscripten_version is active, expected $expected_emscripten." >&2
    echo "  Activate it (emsdk activate $expected_emscripten) or set EXPECTED_EMSCRIPTEN=any to try anyway." >&2
    exit 1
fi

# Always start clean so the result only depends on the tag and the flags below.
rm -rf "$work"
mkdir -p "$work"
echo "build-libktx: cloning KTX-Software $tag"
git clone --quiet --depth 1 --branch "$tag" https://github.com/KhronosGroup/KTX-Software "$work/src"

echo "build-libktx: building ktx_js with Emscripten $emscripten_version"
# CMAKE_EXE_LINKER_FLAGS is appended to KTX-Software's own link options for the ktx_js executable.
emcmake cmake -G Ninja -S "$work/src" -B "$work/build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DKTX_FEATURE_TESTS=OFF \
    -DKTX_FEATURE_TOOLS=OFF \
    "-DCMAKE_EXE_LINKER_FLAGS=-sDYNAMIC_EXECUTION=0"
cmake --build "$work/build" --target ktx_js

# Fail here rather than ship a glue that still needs 'unsafe-eval'.
if grep -Eq 'new Function|newFunc\(Function|[^A-Za-z_.]eval\(' "$work/build/libktx.js"; then
    echo "build-libktx: the built libktx.js still contains new Function or eval." >&2
    exit 1
fi

cp "$work/build/libktx.js" "$root/libktx.js"
cp "$work/build/libktx.wasm" "$root/libktx.wasm"
echo "build-libktx: wrote libktx.js and libktx.wasm (KTX-Software $tag, Emscripten $emscripten_version, -sDYNAMIC_EXECUTION=0)"
