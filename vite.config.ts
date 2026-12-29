import {readFileSync} from "node:fs";
import {defineConfig, type Plugin} from "vite";
import dts from "vite-plugin-dts";

/**
 * This package is browser-only. Fail the library build if a Node filesystem
 * import reaches dist, because a consumer browser build parses every published chunk.
 */
function rejectNodeFilesystemInBrowserBuild(): Plugin {
    return {
        name: "reject-node-filesystem-in-browser-build",
        apply: "build",
        generateBundle(_options, bundle) {
            const nodeImport = /(?:from|import)\s*(?:\(\s*)?["']node:|\bexistsSync\b|\bnode:fs\b/;
            for (const [fileName, item] of Object.entries(bundle)) {
                const source = item.type === "chunk"
                    ? item.code
                    : typeof item.source === "string"
                        ? item.source
                        : "";
                if (source.length > 0 && nodeImport.test(source)) {
                    this.error(
                        `Browser build emitted ${fileName} with a Node filesystem import. ` +
                        "Published dist must not import node:fs.",
                    );
                }
            }
        },
    };
}

/**
 * Emits ris_ktx2.wasm and ris_ktx2_mt.wasm as dist/ris_ktx2.wasm and dist/ris_ktx2_mt.wasm
 * instead of inlining them.
 *
 * Vite always inlines assets in library mode, ignoring `assetsInlineLimit`, so the
 * `new URL("../ris_ktx2.wasm", import.meta.url)` and `new URL("../ris_ktx2_mt.wasm", import.meta.url)`
 * in src/create-ktx-module-async.ts (and the Emscripten glue files) would become 1.6 MB `data:` URLs.
 * This plugin hides those URLs from Vite while it transforms, emits both files, and then writes
 * `new URL("./ris_ktx2.wasm", import.meta.url)` and `new URL("./ris_ktx2_mt.wasm", import.meta.url)`
 * into the built chunks, which is the form a consumer's bundler recognises and which also resolves next
 * to dist/index.js.
 */
function emitRisKtx2Wasm(): Plugin {
    const assets = [
        {
            fileName: "ris_ktx2.wasm",
            source: /new\s+URL\(\s*(["'])(?:\.\.\/)?ris_ktx2\.wasm\1\s*,\s*import\.meta\.url\s*\)/g,
            placeholderExpr: "new URL(__KTX_WASM__, import.meta.url)",
            placeholder: /new\s+URL\(\s*__KTX_WASM__\s*,\s*import\.meta\.url\s*\)/g,
            replaced: 0,
        },
        {
            fileName: "ris_ktx2_mt.wasm",
            source: /new\s+URL\(\s*(["'])(?:\.\.\/)?ris_ktx2_mt\.wasm\1\s*,\s*import\.meta\.url\s*\)/g,
            placeholderExpr: "new URL(__KTX_MT_WASM__, import.meta.url)",
            placeholder: /new\s+URL\(\s*__KTX_MT_WASM__\s*,\s*import\.meta\.url\s*\)/g,
            replaced: 0,
        },
    ];
    return {
        name: "emit-ris-ktx2-wasm",
        apply: "build",
        enforce: "pre",
        transform(code, id) {
            if (!id.endsWith("create-ktx-module-async.ts") && !id.endsWith("ris_ktx2.mjs") && !id.endsWith("ris_ktx2_mt.mjs")) {
                return null;
            }
            let updated = code;
            for (const asset of assets) {
                if (asset.source.test(updated)) {
                    updated = updated.replace(asset.source, asset.placeholderExpr);
                }
            }
            return updated === code ? null : updated;
        },
        renderChunk(code) {
            let updated = code;
            for (const asset of assets) {
                updated = updated.replace(asset.placeholder, () => {
                    asset.replaced++;
                    return `new URL("./${asset.fileName}", import.meta.url)`;
                });
            }
            return updated;
        },
        generateBundle() {
            for (const asset of assets) {
                if (asset.replaced === 0) {
                    this.error(`emit-ris-ktx2-wasm: the ${asset.fileName} URL was not found in any chunk.`);
                }
                this.emitFile({
                    type: "asset",
                    fileName: asset.fileName,
                    source: readFileSync(new URL(`./${asset.fileName}`, import.meta.url)),
                });
            }
        },
    };
}

export default defineConfig({
    build: {
        lib: {
            // formats has no ris_ktx2 import, so consumers can load it without the WebAssembly.
            entry: {index: "src/index.ts", formats: "src/formats.ts"},
            formats: ["es"],
            fileName: (_format, entryName) => `${entryName}.js`,
        },
    },
    plugins: [
        emitRisKtx2Wasm(),
        rejectNodeFilesystemInBrowserBuild(),
        dts(),
    ],
});
