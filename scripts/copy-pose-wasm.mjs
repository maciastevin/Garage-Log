// Puts the posture check's on-device files in public/pose, so it loads nothing from outside the app
// (the artifact page can't fetch other hosts):
// - MediaPipe's vision WebAssembly runtime, copied from node_modules.
// - The pose model as base64 text: the artifact host doesn't serve .task files, so the page fetches this
//   text, decodes it and hands MediaPipe the bytes (src/lib/pose.ts).
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const from = "node_modules/@mediapipe/tasks-vision/wasm";
mkdirSync("public/pose", { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) copyFileSync(`${from}/${f}`, `public/pose/${f}`);
writeFileSync("public/pose/pose_landmarker_full.b64.txt", readFileSync("models/pose_landmarker_full.task").toString("base64"));
