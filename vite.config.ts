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
 * Emits libktx.wasm as dist/libktx.wasm instead of inlining it.
 *
 * Vite always inlines assets in library mode, ignoring `assetsInlineLimit`, so the `new URL("../libktx.wasm",
 * import.meta.url)` in src/createKtxModuleAsync.ts would become a 1.7 MB `data:` URL. This plugin hides that URL from
 * Vite while it transforms, emits the file, and then writes `new URL("./libktx.wasm", import.meta.url)` into the
 * built chunk, which is the form a consumer's bundler recognises and which also resolves next to dist/index.js.
 */
function emitLibktxWasm(): Plugin {
    const source = /new\s+URL\(\s*(["'])\.\.\/libktx\.wasm\1\s*,\s*import\.meta\.url\s*\)/;
    const placeholder = /new\s+URL\(\s*__KTX_WASM__\s*,\s*import\.meta\.url\s*\)/g;
    let replaced = 0;
    return {
        name: "emit-libktx-wasm",
        apply: "build",
        enforce: "pre",
        transform(code, id) {
            if (!id.endsWith("createKtxModuleAsync.ts") || !source.test(code)) {
                return null;
            }
            return code.replace(source, "new URL(__KTX_WASM__, import.meta.url)");
        },
        renderChunk(code) {
            return code.replace(placeholder, () => {
                replaced++;
                return 'new URL("./libktx.wasm", import.meta.url)';
            });
        },
        generateBundle() {
            if (replaced === 0) {
                this.error("emit-libktx-wasm: the libktx.wasm URL was not found in any chunk.");
            }
            this.emitFile({
                type: "asset",
                fileName: "libktx.wasm",
                source: readFileSync(new URL("./libktx.wasm", import.meta.url)),
            });
        },
    };
}

export default defineConfig({
    build: {
        lib: {
            // formats has no libktx import, so consumers can load it without the WebAssembly.
            entry: {index: "src/index.ts", formats: "src/formats.ts"},
            formats: ["es"],
            fileName: (_format, entryName) => `${entryName}.js`,
        },
    },
    plugins: [
        emitLibktxWasm(),
        rejectNodeFilesystemInBrowserBuild(),
        dts(),
    ],
});
