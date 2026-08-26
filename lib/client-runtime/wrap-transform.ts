/**
 * Shared wrap for generated `transform(input)` artefacts.
 * Used by the Web Worker (Play) and the isolated Function runner (factory tests).
 */
export const resolveTransformFn = `
let __fn;
if (typeof transform === "function") __fn = transform;
else if (typeof module.exports === "function") __fn = module.exports;
else if (module.exports && typeof module.exports.transform === "function") __fn = module.exports.transform;
else if (module.exports && typeof module.exports.default === "function") __fn = module.exports.default;
if (typeof __fn !== "function") {
  throw new Error("Generated artefact does not define a callable transform(input)");
}
`.trim()

export const NETWORK_SHADOWS = `
const fetch = () => { throw new Error("network disabled"); };
const XMLHttpRequest = undefined;
const WebSocket = undefined;
const importScripts = () => { throw new Error("importScripts disabled"); };
const indexedDB = undefined;
`.trim()

export const wrapTransformSource = (source: string): string =>
  `
"use strict";
${NETWORK_SHADOWS}
const __logs = [];
const console = {
  log: (...a) => __logs.push(a.map(String).join(" ")),
  info: (...a) => __logs.push(a.map(String).join(" ")),
  warn: (...a) => __logs.push(a.map(String).join(" ")),
  error: (...a) => __logs.push(a.map(String).join(" ")),
  debug: (...a) => __logs.push(a.map(String).join(" ")),
};
const module = { exports: {} };
const exports = module.exports;
${source}
${resolveTransformFn}
`.trim()
