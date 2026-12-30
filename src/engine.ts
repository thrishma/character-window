import wasmLoaderPath from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url";
import wasmBinaryPath from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url";
import moduleLoaderPath from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js?url";
import moduleBinaryPath from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm?url";

/** Where the engine shared by the finders is: one kind for the page, one for the background. */
export const WASM = { wasmLoaderPath, wasmBinaryPath };
export const BACKGROUND_WASM = { wasmLoaderPath: moduleLoaderPath, wasmBinaryPath: moduleBinaryPath };
