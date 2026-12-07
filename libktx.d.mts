/** libktx Emscripten module factory (see scripts/make-libktx-module.mjs). Untyped: its API belongs to libktx. */
declare const LIBKTX: (options?: Record<string, unknown>) => Promise<any>;
export default LIBKTX;
