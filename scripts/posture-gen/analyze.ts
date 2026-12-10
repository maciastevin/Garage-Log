// Compare the app's engine on MediaPipe output against the same engine on the true points.
// Run from the repo: npx vite-node scripts/posture-gen/analyze.ts -- <batch dir>/mp.json <batch dir>/an.json
import fs from "node:fs";
import { analyzePosture, bodyFromLandmarks, type Body } from "../../src/engine/posture";
import { neckPoints, craniovertebralAngle } from "../../src/engine/neck";
import { verticalRoll } from "../../src/engine/roll";

const args = process.argv.slice(2).filter((a) => a !== "--");
const [mpFile, outFile] = args;
const DIR = mpFile.replace(/\/[^/]+$/, "");
// Blender camera roll + = the app's roll − (checked on the rolled renders).
const ROLL_SIGN = -1;
const mp = JSON.parse(fs.readFileSync(mpFile, "utf8"));
const manifest: { id: string; view: "front" | "back" | "side"; posture: string; roll: number; nearSide: string | null; person: string }[] =
  JSON.parse(fs.readFileSync(`${DIR}/manifest.json`, "utf8"));

const bytes = (b64: string) => Uint8Array.from(Buffer.from(b64, "base64"));

const rows: unknown[] = [];
for (const m of manifest) {
  const r = mp[`${m.id}.jpg`];
  if (!r) continue;
  const truthPts = JSON.parse(fs.readFileSync(`${DIR}/${m.id}.jpg.truth.json`, "utf8")) as Record<string, [number, number]>;
  // --- app path ---
  let appSev: Record<string, string> = {};
  let app: Record<string, number> | null = null, appRoll: number | null = null, appWarn: string[] = [];
  let appNeck: { tragus: { x: number; y: number }; c7: { x: number; y: number } } | null = null;
  if (r.poses.length) {
    const body = bodyFromLandmarks(r.poses[0], r.w, r.h)!;
    if (r.mask) {
      const mk = bytes(r.mask.b64);
      const data = Float32Array.from(mk, (q) => q / 255);
      const sx = r.w / r.mask.w, sy = r.h / r.mask.h;
      const toMask = (q: { x: number; y: number }) => ({ x: q.x / sx, y: q.y / sy });
      const near = (body.lShoulder.v ?? 1) >= (body.rShoulder.v ?? 1) ? body.lShoulder : body.rShoulder;
      const ear = { x: (body.lEar.x + body.rEar.x) / 2, y: (body.lEar.y + body.rEar.y) / 2 };
      const neck = neckPoints({ data, width: r.mask.w, height: r.mask.h }, toMask(ear), toMask(body.nose), toMask(near));
      if (neck) {
        body.tragus = { x: neck.tragus.x * sx, y: neck.tragus.y * sy, v: 1 };
        body.c7 = { x: neck.c7.x * sx, y: neck.c7.y * sy, v: 1 };
        appNeck = { tragus: body.tragus, c7: body.c7 };
      }
    }
    // roll as photoRoll does it
    const g = { data: bytes(r.gray.b64), width: r.gray.w, height: r.gray.h };
    const scale = r.gray.h / r.h;
    const pts = Object.values(body).filter((q) => !!q && ((q as { v?: number }).v ?? 1) > 0.3) as { x: number }[];
    const xs = pts.map((q) => q.x * scale);
    const margin = 0.08 * r.gray.w;
    const yMax = Math.max(body.lAnkle.y, body.rAnkle.y) * scale;
    appRoll = verticalRoll(g, { x0: Math.min(...xs) - margin, x1: Math.max(...xs) + margin, yMax })?.roll ?? null;
    const res = analyzePosture(body, m.view, appRoll);
    app = Object.fromEntries(res.findings.filter((f) => typeof f.n === "number").map((f) => [f.key, f.n!]));
    appSev = Object.fromEntries(res.findings.map((f) => [f.key, f.severity]));
    appWarn = res.warnings;
  }
  // --- truth path: same engine on the true points ---
  const P = (k: string, v = 1) => ({ x: truthPts[k][0], y: truthPts[k][1], v });
  const nearLeft = m.nearSide === "left";
  const vis = (side: "l" | "r") => (m.view !== "side" ? 1 : (side === "l") === nearLeft ? 1 : 0.4);
  const tb: Body = {
    nose: P("nose"), lEar: P("lEar", vis("l")), rEar: P("rEar", vis("r")),
    lShoulder: P("lShoulder", vis("l")), rShoulder: P("rShoulder", vis("r")), lHip: P("lHip", vis("l")), rHip: P("rHip", vis("r")),
    lKnee: P("lKnee", vis("l")), rKnee: P("rKnee", vis("r")), lAnkle: P("lAnkle", vis("l")), rAnkle: P("rAnkle", vis("r")),
  } as Body;
  if (m.view === "side") {
    tb.tragus = nearLeft ? tb.lEar : tb.rEar;
    tb.c7 = P("c7");
  }
  const trueRoll = ROLL_SIGN * m.roll;
  const tr = analyzePosture(tb, m.view, trueRoll);
  const truth = Object.fromEntries(tr.findings.filter((f) => typeof f.n === "number").map((f) => [f.key, f.n!]));
  const truthSev = Object.fromEntries(tr.findings.map((f) => [f.key, f.severity]));
  // Neck point errors in pixels and as share of head height (ear→top)
  let neckErr: Record<string, number> | null = null;
  if (m.view === "side" && appNeck) {
    const t = nearLeft ? truthPts.lEar : truthPts.rEar, c = truthPts.c7;
    neckErr = {
      tragusDx: appNeck.tragus.x - t[0], tragusDy: appNeck.tragus.y - t[1],
      c7Dx: appNeck.c7.x - c[0], c7Dy: appNeck.c7.y - c[1],
      cvaTrue: craniovertebralAngle({ x: t[0], y: t[1] }, { x: c[0], y: c[1] }),
    };
  }
  rows.push({ ...m, appRoll, trueRoll, app, truth, appSev, truthSev, appWarn, neckErr, detected: r.poses.length > 0 });
}
fs.writeFileSync(outFile, JSON.stringify(rows, null, 1));
console.log("rows", rows.length);
