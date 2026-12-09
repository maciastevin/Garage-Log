import { packImage } from "../engine/anatomy";
import { toGray, verticalRoll } from "../engine/roll";
import { neckPoints } from "../engine/neck";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { bodyFromLandmarks, type Body } from "../engine/posture";
import type { SampleLike } from "../data/backend";

/**
 * Finds body landmarks in a photo. First choice: MediaPipe Pose on the phone (the model and its WebAssembly runtime
 * ship with the app in /pose, nothing leaves the device). If that can't start (old browser, blocked WebAssembly),
 * Claude estimates the same points from the photo; that's less precise and the result says so.
 */
export type PoseSource = "device" | "claude";

let landmarker: Promise<PoseLandmarker> | null = null;

function base(): string {
  return new URL("pose", document.baseURI).href;
}

/** The model ships as base64 text (the host doesn't serve .task files); decode it back to bytes. */
async function loadModel(): Promise<Uint8Array> {
  const res = await fetch(`${base()}/pose_landmarker_full.b64.txt`);
  if (!res.ok) throw new Error(`Pose model didn't load (${res.status})`);
  const bin = atob((await res.text()).trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function loadLandmarker(): Promise<PoseLandmarker> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const [files, model] = await Promise.all([FilesetResolver.forVisionTasks(base()), loadModel()]);
  // The body outline (segmentation mask) finds C7 and the ear for the neck angle. Only on the GPU: on the CPU
  // delegate this MediaPipe build aborts when asked for masks (Dec 9 2026), so the CPU fallback goes without.
  const opts = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetBuffer: model, delegate },
    runningMode: "IMAGE" as const,
    numPoses: 3,
    outputSegmentationMasks: delegate === "GPU",
  });
  const gl = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
  if (gl) {
    try {
      return await PoseLandmarker.createFromOptions(files, opts("GPU"));
    } catch { /* fall through to CPU */ }
  }
  return await PoseLandmarker.createFromOptions(files, opts("CPU"));
}

/** Starts loading the model early (e.g. when the posture check opens), so the first photo is quick. */
export function warmPose(): Promise<unknown> {
  if (!landmarker) {
    landmarker = loadLandmarker();
    landmarker.catch(() => { landmarker = null; });
  }
  return landmarker.catch(() => null);
}

export async function decodePhoto(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Raw pixels: MediaPipe reads these without WebGL, so detection also works where WebGL is blocked. */
function pixels(img: HTMLImageElement): ImageData {
  const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

async function onDevice(img: HTMLImageElement): Promise<{ body: Body; world: { x: number; y: number; z: number }[] | null; image: number[] } | null> {
  warmPose();
  const lm = await landmarker!;
  const res = lm.detect(pixels(img));
  // Several people in the photo: the one standing nearest the camera fills the most height.
  const size = (p: { x: number; y: number; visibility?: number }[]) => {
    const seen = p.filter((q) => (q.visibility ?? 1) > 0.5);
    return seen.length < 8 ? 0 : Math.max(...seen.map((q) => q.y)) - Math.min(...seen.map((q) => q.y));
  };
  const order = res.landmarks.map((p, i) => [size(p), i] as const).sort((a, b) => b[0] - a[0]);
  if (!order.length) return null;
  const i = order[0][1];
  const body = bodyFromLandmarks(res.landmarks[i], img.naturalWidth, img.naturalHeight);
  const masks = (res as { segmentationMasks?: { width: number; height: number; getAsFloat32Array(): Float32Array; close(): void }[] }).segmentationMasks;
  try {
    const m = masks?.[i];
    if (body && m) {
      // Mask pixels → photo pixels.
      const sx = img.naturalWidth / m.width, sy = img.naturalHeight / m.height;
      const toMask = (q: { x: number; y: number }) => ({ x: q.x / sx, y: q.y / sy });
      const near = (body.lShoulder.v ?? 1) >= (body.rShoulder.v ?? 1) ? body.lShoulder : body.rShoulder;
      const ear = { x: (body.lEar.x + body.rEar.x) / 2, y: (body.lEar.y + body.rEar.y) / 2 };
      const neck = neckPoints({ data: m.getAsFloat32Array(), width: m.width, height: m.height }, toMask(ear), toMask(body.nose), toMask(near));
      if (neck) {
        body.tragus = { x: neck.tragus.x * sx, y: neck.tragus.y * sy, v: 1 };
        body.c7 = { x: neck.c7.x * sx, y: neck.c7.y * sy, v: 1 };
      }
    }
  } catch (e) {
    console.warn("pose: outline unavailable", e);
  } finally {
    masks?.forEach((m) => m.close());
  }
  return body ? { body, world: res.worldLandmarks?.[i] ?? null, image: packImage(res.landmarks[i], img.naturalWidth, img.naturalHeight) } : null;
}

const POINTS = ["nose", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle"] as const;

async function byClaude(img: HTMLImageElement, sample: SampleLike): Promise<Body | null> {
  // Downscale: enough detail for joints, small enough to send.
  const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const data = await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("encode"))), "image/jpeg", 0.85));
  const prompt =
    "Find these body landmarks in the photo of a standing person: " + POINTS.join(", ") +
    ". left/right are the PERSON's own sides. Reply with JSON only: an object mapping each name to {\"x\": number, \"y\": number, \"visible\": boolean}, " +
    "x and y as fractions of image width and height (0 to 1, origin top-left). Use joint centres: ankle = ankle bone, hip = hip joint, shoulder = shoulder joint.";
  const out = (await sample.json(prompt, { images: [data], modelTier: "default", cache: false })) as Record<string, { x: number; y: number; visible?: boolean }>;
  const at = (k: string) => {
    const q = out?.[k];
    return q && Number.isFinite(q.x) && Number.isFinite(q.y) ? { x: q.x * img.naturalWidth, y: q.y * img.naturalHeight, v: q.visible === false ? 0 : 0.9 } : { x: 0, y: 0, v: 0 };
  };
  const b: Body = {
    nose: at("nose"), lEar: at("left_ear"), rEar: at("right_ear"), lShoulder: at("left_shoulder"), rShoulder: at("right_shoulder"),
    lHip: at("left_hip"), rHip: at("right_hip"), lKnee: at("left_knee"), rKnee: at("right_knee"), lAnkle: at("left_ankle"), rAnkle: at("right_ankle"),
  };
  return Object.values(b).filter((q) => (q.v ?? 0) > 0).length >= 7 ? b : null;
}

export interface Found {
  body: Body;
  source: PoseSource;
  /** 3D joints in metres (MediaPipe world landmarks), on-device only. Drives the 3D body view. */
  world: { x: number; y: number; z: number }[] | null;
  /** Photo landmarks (packImage), on-device only: what the 3D figure's left–right and height come from. */
  image?: number[] | null;
  /** Phone roll read from the photo's background (engine/roll.ts), degrees; null when no straight vertical edges. */
  roll?: number | null;
}

/**
 * Phone roll from door frames and wall edges beside the person: the photo is shrunk to 600 px tall, the person's
 * box (with a margin) and everything below their ankles are left out.
 */
export function photoRoll(img: HTMLImageElement, body: Body): number | null {
  try {
    const h = 600, scale = h / img.naturalHeight, w = Math.round(img.naturalWidth * scale);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h);
    const pts = Object.values(body).filter((q): q is { x: number; y: number; v?: number } => !!q && (q.v ?? 1) > 0.3);
    const xs = pts.map((q) => q.x * scale);
    const margin = 0.08 * w;
    const yMax = Math.max(body.lAnkle.y, body.rAnkle.y) * scale;
    return verticalRoll(toGray(px.data, w, h), { x0: Math.min(...xs) - margin, x1: Math.max(...xs) + margin, yMax })?.roll ?? null;
  } catch {
    return null;
  }
}

export async function findBody(img: HTMLImageElement, sample: SampleLike | null): Promise<Found | null> {
  // Browser tests only (e2e/posture-steady.spec.ts): queued joints stand in for detection, since the test
  // machine has no photos of a person. Never set by the app.
  const stub = (globalThis as { __glPoseStub?: Found[] }).__glPoseStub;
  if (stub?.length) return stub.shift()!;
  try {
    const found = await onDevice(img);
    if (found) return { ...found, source: "device", roll: photoRoll(img, found.body) };
    return null; // The model ran and saw no one: a fallback guess would be worse than "retake".
  } catch (e) {
    console.warn("pose: on-device detection failed", e);
    if (!sample) throw new Error("Pose detection couldn't start on this phone. Try again in your phone's browser, or update it.");
    const body = await byClaude(img, sample);
    return body ? { body, source: "claude", world: null, roll: photoRoll(img, body) } : null;
  }
}
