// Copies MediaPipe's vision WebAssembly runtime next to the pose model, so the posture check loads nothing
// from outside the app (the artifact page can't fetch other hosts).
import { copyFileSync, mkdirSync } from "node:fs";
const from = "node_modules/@mediapipe/tasks-vision/wasm";
mkdirSync("public/pose", { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) copyFileSync(`${from}/${f}`, `public/pose/${f}`);
