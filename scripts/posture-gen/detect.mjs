// Run MediaPipe Pose (GPU delegate, with segmentation masks, as the phone does) on rendered pictures in headless Chrome.
// node scripts/posture-gen/detect.mjs <batch dir> <batch dir>/mp.json <name.jpg>...   (PW_CHROME = path to Chrome)
import { chromium } from "playwright";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const [dir, outFile, ...names] = process.argv.slice(2);
const types = { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".jpg": "image/jpeg", ".html": "text/html", ".task": "application/octet-stream" };
const srv = http.createServer((q, r) => {
  // The page, MediaPipe's files from the repo, and the pictures from the batch folder.
  const repo = new URL("../../", import.meta.url).pathname;
  const fixed = { "/": new URL("./detect.html", import.meta.url).pathname,
    "/vision_bundle.mjs": repo + "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs",
    "/vision_wasm_internal.js": repo + "node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js",
    "/vision_wasm_internal.wasm": repo + "node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm",
    "/pose_landmarker_full.task": repo + "models/pose_landmarker_full.task" };
  const p = fixed[q.url] ?? path.join(dir, decodeURIComponent(q.url));
  if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(r);
}).listen(8766);
const b = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const page = await b.newPage();
await page.goto("http://localhost:8766/"); await page.waitForFunction(() => window.ready);
const out = await page.evaluate((n) => window.run(n), names);
fs.writeFileSync(outFile, JSON.stringify(out));
for (const n of names) console.log(n, out[n].poses.length, "poses");
await b.close(); srv.close();
