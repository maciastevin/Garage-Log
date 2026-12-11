import { DialogKeys } from "./DialogKeys";
import { useEffect, useMemo, useRef, useState } from "react";
import { fromImage, fuseViews, muscleName, muscleStates, segmentFor, segmentTransforms, skinWeights, tendonEnds, toScene, transformPoint, type FindingInput, type Vec3 } from "../engine/anatomy";
import { activeDeviations, gaitDeviations, gaitPose, muscleActivity, walkTransforms, withFootPosture, type Deviation } from "../engine/gait";
import { boneOffsets, cmPerUnit, effectsFor, painAnchor, painSpots, type PainSpot } from "../engine/postureEffects";
import { lerpPoints } from "../engine/compare";
import { CloseIcon } from "./Icons";
import "./Body3D.css";

type Layer = "both" | "muscles" | "skeleton";
type ViewName = "front" | "side" | "back" | "feet";
type Panel = "muscles" | "bones" | "pain";

const COLORS = { work: 0xff8a2a, bone: 0xe6dcc8, soft: 0xcfd6d4, tendon: 0xdccdb8, neutral: 0xa85f52, tight: 0xe0714f, weak: 0x6fa8e6, pain: 0xff5a4a, offset: 0xf5b642 };
const CYCLE_S = 1.15;

/** public/anatomy/bp3d.json: BodyParts3D meshes, simplified and grouped (scripts/build-anatomy.py). */
interface AnatomyFile {
  credit: string;
  q: number;
  joints: Record<string, Vec3>;
  parts: { id: string; kind: "bone" | "muscle"; seg: string; pos: string; idx: string; i32: boolean }[];
}
let anatomyFile: Promise<AnatomyFile> | null = null;
function loadAnatomy(): Promise<AnatomyFile> {
  anatomyFile ??= fetch(new URL("anatomy/bp3d.json", document.baseURI).href).then((r) => {
    if (!r.ok) throw new Error(`anatomy ${r.status}`);
    return r.json() as Promise<AnatomyFile>;
  });
  anatomyFile.catch(() => { anatomyFile = null; });
  return anatomyFile;
}
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
const spotId = (p: PainSpot) => `${p.area}-${p.side ?? "mid"}`;

/** Cartilage and ligaments are drawn paler than bone; tendons paler than muscle. */
const SOFT = /^(ribCartilage|plantarLigament|inguinal)/;
const TENDON = /^achilles/;
const BARE = /^(skull|jaw|hand|foot|toes)/;
const baseColor = (id: string, kind: string) => (SOFT.test(id) ? COLORS.soft : kind === "bone" ? COLORS.bone : TENDON.test(id) ? COLORS.tendon : COLORS.neutral);

/** Saved 3D joints per view (each 99 numbers). */
export interface ViewWorlds { front?: number[]; back?: number[]; side?: number[] }

interface Api {
  setLayer: (l: Layer) => void;
  view: (v: ViewName) => void;
  select: (id: string | null) => void;
  setPanel: (p: Panel) => void;
  setWalk: (w: { on: boolean; playing: boolean; slow: boolean; amp: number; work: boolean }) => void;
  pickSpot: (id: string | null) => void;
  /** Before and after: 0 = the earlier checks, 1 = the later ones. */
  setMorph: (t: number) => void;
}

/** An earlier set of checks to morph from (before and after). */
export interface BeforeChecks { views: ViewWorlds; findings: FindingInput[]; label: string; afterLabel: string }

/**
 * 3D body view: a real anatomy model posed on your joints, muscles coloured by what the findings suggest. It can
 * walk (carrying your posture and the gait changes your findings point to), show how far each bone sits from the
 * reference body, and mark where these patterns commonly cause pain. three.js loads only when this opens.
 */
export function Body3D({ views, findings, heightIn, before, onClose }: { views: ViewWorlds; findings: FindingInput[]; heightIn?: number; before?: BeforeChecks; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const [layer, setLayer] = useState<Layer>("both");
  const [panel, setPanel] = useState<Panel>("muscles");
  const [selected, setSelected] = useState<string | null>(null);
  const [spot, setSpot] = useState<string | null>(null);
  const [walk, setWalk] = useState({ on: false, playing: true, slow: false, amp: 1, work: true });
  const [caption, setCaption] = useState<Deviation[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "nogl">("loading");
  const states = useMemo(() => muscleStates(findings), [findings]);
  const roughViews = (["front", "back", "side"] as const).filter((v) => views[v] && !fromImage(views[v]));
  const devs = useMemo(() => gaitDeviations(findings, states), [findings, states]);
  const effects = useMemo(() => effectsFor(findings), [findings]);
  const spots = useMemo(() => painSpots(effects), [effects]);
  const [model, setModel] = useState<AnatomyFile | null>(null);
  useEffect(() => { loadAnatomy().then(setModel).catch(() => setStatus("nogl")); }, []);
  // Each direction from the photo that sees it: left–right from the front, forward–back from the side.
  const fused = useMemo(() => model && fuseViews({
    front: views.front && toScene(views.front), back: views.back && toScene(views.back), side: views.side && toScene(views.side),
  }, model.joints), [model, views]);
  const rough = roughViews.length > 0;
  const offsets = useMemo(() => (model && fused && !rough ? boneOffsets(fused.points, model.joints, fused.from, findings, cmPerUnit(model.joints, heightIn)) : []), [model, fused, findings, heightIn, rough]);
  const flagged = Object.entries(states);
  // Before and after: the earlier figure, fused the same way, and its measurements.
  const statesBefore = useMemo(() => (before ? muscleStates(before.findings) : null), [before]);
  const fusedBefore = useMemo(() => model && before && fuseViews({
    front: before.views.front && toScene(before.views.front), back: before.views.back && toScene(before.views.back), side: before.views.side && toScene(before.views.side),
  }, model.joints), [model, before]);
  const offsetsBefore = useMemo(() => (model && fusedBefore && before ? boneOffsets(fusedBefore.points, model.joints, fusedBefore.from, before.findings, cmPerUnit(model.joints, heightIn)) : []), [model, fusedBefore, before, heightIn]);
  const comparing = !!fusedBefore;
  const [morph, setMorph] = useState(1);
  const [morphPlay, setMorphPlay] = useState(false);
  useEffect(() => {
    if (!morphPlay) return;
    // Back and forth between before and after: 1.6 s each way, a short hold at each end.
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const x = ((now - t0) / 4000) % 1;
      const v = x < 0.1 ? 0 : x < 0.5 ? (x - 0.1) / 0.4 : x < 0.6 ? 1 : 1 - (x - 0.6) / 0.4;
      setMorph(v * v * (3 - 2 * v));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [morphPlay]);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    if (!model || !fused) return;
    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      if (disposed || !host.current) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        setStatus("nogl");
        return;
      }
      const el = host.current;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 20);
      // Key light from front-above (casts the shadows), cool fill from the side, warm rim from behind.
      scene.add(new THREE.HemisphereLight(0xfff4e6, 0x2c2622, 0.75));
      const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.012;
      scene.add(sun, sun.target);
      const fill = new THREE.DirectionalLight(0xcfe0ff, 0.7);
      const rim = new THREE.DirectionalLight(0xffd9b0, 1.3);
      scene.add(fill, rim);
      const v3 = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2]);
      const file = model;
      const pts = fused.points;
      // Joints from your photos, then each foot rolled in or out as the feet check rated it.
      const standing = withFootPosture(segmentTransforms(file.joints, pts), file.joints, findings);
      const ptsBefore = fusedBefore?.points;
      const standingAt = (t: number) => (ptsBefore && t < 1
        ? withFootPosture(segmentTransforms(file.joints, lerpPoints(ptsBefore, pts, t)), file.joints, t < 0.5 ? before!.findings : findings)
        : standing);
      let colorStates = states;
      const hipMid = v3(pts[23]).add(v3(pts[24])).multiplyScalar(0.5);
      const shMid = v3(pts[11]).add(v3(pts[12])).multiplyScalar(0.5);
      const rightFlat = v3(pts[11]).sub(v3(pts[12])).setY(0).normalize();
      const fwdFlat = new THREE.Vector3().crossVectors(rightFlat, new THREE.Vector3(0, 1, 0)).normalize().negate();
      if (v3(pts[0]).sub(v3(pts[7]).add(v3(pts[8])).multiplyScalar(0.5)).dot(fwdFlat) < 0) fwdFlat.negate();

      // Rigid parts take their segment's matrix on the GPU; parts that span two segments are blended per vertex.
      interface Skinned { base: Float32Array; a: string; b: string; w: Float32Array }
      const meshes: InstanceType<typeof THREE.Mesh>[] = [];
      for (const part of file.parts) {
        const note = part.kind === "muscle" ? states[part.id] : undefined;
        const q = new Int16Array(bytes(part.pos));
        const pos = new Float32Array(q.length);
        for (let n = 0; n < q.length; n++) pos[n] = q[n] * file.q;
        const g = new THREE.BufferGeometry();
        const seg = segmentFor(part.id, part.seg);
        const skin = skinWeights(part.id, seg, pos, file.joints);
        g.setAttribute("position", new THREE.BufferAttribute(skin ? pos.slice() : pos, 3));
        g.setIndex(new THREE.BufferAttribute(part.i32 ? new Uint32Array(bytes(part.idx)) : new Uint16Array(bytes(part.idx)), 1));
        g.computeVertexNormals();
        // Limb muscles pale toward their ends, where the belly turns to tendon.
        const ends = part.kind === "muscle" ? tendonEnds(part.id, pos) : null;
        if (ends) {
          const col = new Float32Array(ends.length * 3);
          for (let n = 0; n < ends.length; n++) { col[n * 3] = 1 + 0.28 * ends[n]; col[n * 3 + 1] = 1 + 1.05 * ends[n]; col[n * 3 + 2] = 1 + 1.15 * ends[n]; }
          g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        }
        const mat = new THREE.MeshStandardMaterial({
          vertexColors: !!ends,
          color: note ? COLORS[note.state] : baseColor(part.id, part.kind),
          roughness: part.kind === "bone" ? 0.62 : 0.42,
          metalness: 0,
          transparent: part.kind === "muscle",
        });
        const mesh = new THREE.Mesh(g, mat);
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { id: part.id, kind: part.kind, base: baseColor(part.id, part.kind), seg, skin: skin ? ({ base: pos, ...skin } as Skinned) : null };
        scene.add(mesh);
        meshes.push(mesh);
      }

      // Pain markers: soft red spheres that ride on their segment.
      const markerGeo = new THREE.SphereGeometry(0.02, 20, 14);
      const markers = spots.map((p) => {
        const a = painAnchor(p.area, p.side, file.joints);
        const m = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color: COLORS.pain, transparent: true, opacity: 0.75, depthTest: false }));
        m.renderOrder = 10;
        m.userData = { id: spotId(p), seg: a.seg, p: a.p };
        m.visible = false;
        scene.add(m);
        return m;
      });

      // Bone offsets: amber line from where the bone would sit on the reference body to where yours sits.
      const offsetGroup = new THREE.Group();
      for (const o of offsets) {
        if (o.show ? !(o.key === "footOut" || o.key === "footIn") || o.severity === "ok" : o.unit !== "cm" || o.value < 0.5) continue;
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(o.from), v3(o.to)]), new THREE.LineBasicMaterial({ color: COLORS.offset, depthTest: false }));
        line.renderOrder = 11;
        const ghost = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), new THREE.MeshBasicMaterial({ color: COLORS.offset, transparent: true, opacity: 0.45, depthTest: false }));
        ghost.position.copy(v3(o.from));
        ghost.renderOrder = 11;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), new THREE.MeshBasicMaterial({ color: COLORS.offset, depthTest: false }));
        dot.position.copy(v3(o.to));
        dot.renderOrder = 11;
        offsetGroup.add(line, ghost, dot);
      }
      offsetGroup.visible = false;
      scene.add(offsetGroup);

      // Guides, drawn over the body like the lines on the photo: a plumb line straight up from between the ankles,
      // level lines at shoulder and hip height, and your own shoulder and hip lines in amber beside them, so a tilt
      // or a lean reads against the reference instead of hiding behind the figure.
      const guides = new THREE.Group();
      const ankle = v3(pts[27]).add(v3(pts[28])).multiplyScalar(0.5);
      const top = Math.max(...pts.map((p) => p[1])) + 0.12;
      // Real thickness (thin rods), since WebGL lines are one pixel wide on a phone.
      const white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false });
      const amber = new THREE.MeshBasicMaterial({ color: COLORS.offset, depthTest: false });
      const rod = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
      const yAxis = new THREE.Vector3(0, 1, 0);
      const bar = (a: InstanceType<typeof THREE.Vector3>, b: InstanceType<typeof THREE.Vector3>, r: number, mat: InstanceType<typeof THREE.Material>) => {
        const m = new THREE.Mesh(rod, mat);
        const d = b.clone().sub(a);
        m.scale.set(r, d.length(), r);
        m.position.copy(a).addScaledVector(d, 0.5);
        m.quaternion.setFromUnitVectors(yAxis, d.normalize());
        m.renderOrder = 12;
        guides.add(m);
      };
      const dashedBar = (a: InstanceType<typeof THREE.Vector3>, b: InstanceType<typeof THREE.Vector3>) => {
        const len = a.distanceTo(b), n = Math.max(1, Math.round(len / 0.05));
        for (let i = 0; i < n; i++) bar(a.clone().lerp(b, i / n), a.clone().lerp(b, (i + 0.6) / n), 0.0035, white);
      };
      dashedBar(ankle.clone().setY(ankle.y - 0.05), ankle.clone().setY(top));
      for (const [l, r] of [[11, 12], [23, 24]] as const) {
        const a = v3(pts[l]), b = v3(pts[r]);
        const c = a.clone().add(b).multiplyScalar(0.5);
        const half = a.distanceTo(b) / 2 + 0.08;
        dashedBar(c.clone().addScaledVector(rightFlat, -half), c.clone().addScaledVector(rightFlat, half));
        const d = b.clone().sub(a).normalize();
        bar(a.clone().addScaledVector(d, -0.05), b.clone().addScaledVector(d, 0.05), 0.005, amber);
      }
      // Midline marks: the head (on the model, between the ears), between the shoulders, between the hips.
      const headMid = v3(transformPoint(standing.head, file.joints["ear-left"])).add(v3(transformPoint(standing.head, file.joints["ear-right"]))).multiplyScalar(0.5);
      const dotGeo = new THREE.SphereGeometry(0.014, 12, 8);
      for (const p of [headMid, shMid, hipMid]) {
        const m = new THREE.Mesh(dotGeo, amber);
        m.position.copy(p);
        m.renderOrder = 13;
        guides.add(m);
      }
      scene.add(guides);
      // The floor sits under the posed feet (toe points from a front photo read low, so they can't set it).
      const floorY = Math.min(...(["left", "right"] as const).flatMap((sd) => ["heel", "mtp", "toe"].map((j) => transformPoint(standing[j === "toe" ? `toes-${sd}` : `foot-${sd}`], file.joints[`${j}-${sd}`])[1]))) - 0.012;
      const floor = new THREE.Mesh(new THREE.CircleGeometry(0.62, 64), new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.95, metalness: 0 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(ankle.x, floorY, ankle.z);
      floor.receiveShadow = true;
      // Lights follow the way you face.
      const up3 = new THREE.Vector3(0, 1, 0);
      sun.target.position.set(ankle.x, floorY + 0.8, ankle.z);
      sun.position.copy(sun.target.position).addScaledVector(fwdFlat, 2.2).addScaledVector(rightFlat, 1.1).addScaledVector(up3, 2.6);
      const sc = sun.shadow.camera;
      sc.left = -1.1; sc.right = 1.1; sc.top = 1.3; sc.bottom = -1.3; sc.near = 0.5; sc.far = 8;
      sc.updateProjectionMatrix();
      fill.position.copy(sun.target.position).addScaledVector(rightFlat, -2.5).addScaledVector(fwdFlat, 0.8).addScaledVector(up3, 0.6);
      rim.position.copy(sun.target.position).addScaledVector(fwdFlat, -2.6).addScaledVector(rightFlat, -0.6).addScaledVector(up3, 1.8);
      scene.add(floor);

      const tmp = new THREE.Vector3();
      let animating = false;
      const pose = (moves: Record<string, number[]>) => {
        const m = (seg: string) => moves[seg] ?? moves.trunk;
        for (const mesh of meshes) {
          const { seg, skin } = mesh.userData as { seg: string; skin: Skinned | null };
          if (!skin) { mesh.matrix.fromArray(m(seg)); continue; }
          mesh.matrix.identity();
          const A = m(skin.a), B = m(skin.b);
          const attr = mesh.geometry.getAttribute("position") as InstanceType<typeof THREE.BufferAttribute>;
          const out = attr.array as Float32Array, base = skin.base;
          for (let i = 0, n = skin.w.length; i < n; i++) {
            const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], w = skin.w[i], u = 1 - w;
            out[i * 3] = u * (A[0] * x + A[4] * y + A[8] * z + A[12]) + w * (B[0] * x + B[4] * y + B[8] * z + B[12]);
            out[i * 3 + 1] = u * (A[1] * x + A[5] * y + A[9] * z + A[13]) + w * (B[1] * x + B[5] * y + B[9] * z + B[13]);
            out[i * 3 + 2] = u * (A[2] * x + A[6] * y + A[10] * z + A[14]) + w * (B[2] * x + B[6] * y + B[10] * z + B[14]);
          }
          attr.needsUpdate = true;
          // Normals are the costly part: refresh them every third frame, staggered across meshes.
          const tick = (mesh.userData.tick = ((mesh.userData.tick as number | undefined) ?? mesh.id) + 1);
          if (!animating || tick % 3 === 0) { mesh.geometry.computeVertexNormals(); mesh.geometry.computeBoundingSphere(); }
        }
        for (const mk of markers) {
          const { seg, p } = mk.userData as { seg: string; p: Vec3 };
          mk.position.copy(tmp.fromArray(transformPoint(m(seg), p)));
        }
      };
      pose(standing);

      const target = hipMid.clone().add(new THREE.Vector3(0, -0.05, 0));
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(target);
      controls.enablePan = false;
      controls.minDistance = 0.3;
      controls.maxDistance = 5;

      const render = () => renderer.render(scene, camera);
      controls.addEventListener("change", render);
      const feetTarget = ankle.clone().setY(floorY + 0.05);
      const view = (v: ViewName) => {
        if (v === "feet") {
          // Close on the feet, from the front, a little above and to the side.
          controls.target.copy(feetTarget);
          camera.position.copy(feetTarget).addScaledVector(fwdFlat, 0.8).addScaledVector(rightFlat, 0.2).add(new THREE.Vector3(0, 0.32, 0));
          controls.update();
          render();
          return;
        }
        controls.target.copy(target);
        const d = v === "front" ? fwdFlat : v === "back" ? fwdFlat.clone().negate() : rightFlat;
        camera.position.copy(target).addScaledVector(d, 2.9).add(new THREE.Vector3(0, 0.15, 0));
        controls.update();
        render();
      };
      const size = () => {
        const w = el.clientWidth, h = el.clientHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        render();
      };
      const ro = new ResizeObserver(size);
      ro.observe(el);

      let current: Layer = "both";
      let picked: string | null = null;
      let pickedSpot: string | null = null;
      let curPanel: Panel = "muscles";
      let walkState = { on: false, playing: true, slow: false, amp: 1, work: true };
      let activity: Record<string, number> = {};
      const paint = (quiet = false) => {
        for (const m of meshes) {
          const { id, kind } = m.userData as { id: string; kind: string };
          // Muscles-only keeps the bones no muscle here covers (skull, jaw, hands, feet), so the figure stays whole.
          m.visible = current === "both" || (current === "muscles" ? kind === "muscle" || BARE.test(id) : kind === "bone");
          const mm = m.material as InstanceType<typeof THREE.MeshStandardMaterial>;
          if (kind === "muscle") {
            const dim = curPanel !== "muscles";
            const st = colorStates[id];
            mm.color.setHex(st ? COLORS[st.state] : (m.userData.base as number));
            mm.opacity = current === "both" ? (st && !dim ? 0.95 : dim ? 0.35 : 0.5) : 1;
            mm.depthWrite = mm.opacity === 1;
          }
          const sel = picked != null && id === picked;
          const act = walkState.on && walkState.work ? activity[id] ?? 0 : 0;
          if (kind === "muscle" && walkState.on && walkState.work && current !== "skeleton") {
            // Working muscles glow warm and turn solid; resting ones fade back.
            mm.emissive.setHex(sel ? 0xffffff : COLORS.work);
            mm.emissiveIntensity = sel ? 0.35 : 0.3 * act;
            if (current === "both") { mm.opacity = 0.3 + 0.7 * act; mm.depthWrite = mm.opacity > 0.9; }
            continue;
          }
          mm.emissive.setHex(sel ? 0xffffff : colorStates[id] && curPanel === "muscles" ? COLORS[colorStates[id].state] : 0x000000);
          mm.emissiveIntensity = sel ? 0.35 : colorStates[id] ? 0.18 : 0;
        }
        for (const mk of markers) {
          mk.visible = curPanel === "pain";
          const on = pickedSpot === (mk.userData as { id: string }).id;
          mk.scale.setScalar(on ? 1.6 : 1);
          (mk.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = pickedSpot && !on ? 0.35 : 0.8;
        }
        offsetGroup.visible = curPanel === "bones" && !walkState.on;
        guides.visible = !walkState.on;
        if (!quiet) render();
      };

      // Walking: in place, like a treadmill.
      let raf = 0, t = 0, last = 0, lastCap = "";
      const frame = (now: number) => {
        raf = 0;
        if (!walkState.on) return;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        if (walkState.playing) t = (t + dt / (CYCLE_S * (walkState.slow ? 2.4 : 1))) % 1;
        pose(walkTransforms(standing, file.joints, pts, gaitPose(t, devs, walkState.amp)));
        if (walkState.work) { activity = muscleActivity(t, states); paint(true); }
        const act = activeDeviations(t, devs);
        const key = act.map((d) => d.text).join("|");
        if (key !== lastCap) { lastCap = key; setCaption(act); }
        // Markers pulse while walking.
        const pulse = 1 + 0.18 * Math.sin(now / 160);
        for (const mk of markers) if (mk.visible) mk.scale.setScalar((pickedSpot === (mk.userData as { id: string }).id ? 1.6 : 1) * pulse);
        render();
        if (walkState.playing) raf = requestAnimationFrame(frame);
      };
      const setWalkApi = (w: typeof walkState) => {
        const was = walkState.on;
        walkState = w;
        if (raf) cancelAnimationFrame(raf), (raf = 0);
        animating = w.on && w.playing;
        if (w.on) { last = 0; raf = requestAnimationFrame(frame); }
        else if (was) { pose(standing); setCaption([]); lastCap = ""; t = 0; }
        paint();
      };
      const setMorphApi = (t: number) => {
        if (!ptsBefore || walkState.on) return;
        colorStates = t < 0.5 && statesBefore ? statesBefore : states;
        pose(standingAt(t));
        paint();
      };
      api.current = {
        setMorph: setMorphApi,
        setLayer: (l) => { current = l; paint(); },
        view,
        select: (id) => { picked = id; paint(); },
        setPanel: (p) => { curPanel = p; paint(); },
        setWalk: setWalkApi,
        pickSpot: (id) => { pickedSpot = id; paint(); },
      };

      // Tap a muscle or bone to name it (ignore drags).
      const ray = new THREE.Raycaster();
      let down: { x: number; y: number } | null = null;
      const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
      const onUp = (e: PointerEvent) => {
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
        const r = renderer.domElement.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
        const spotHit = ray.intersectObjects(markers.filter((m) => m.visible), false)[0];
        if (spotHit) { setSpot((spotHit.object.userData as { id: string }).id); return; }
        const hit = ray.intersectObjects(meshes.filter((m) => m.visible), false)[0];
        const id = hit ? (hit.object.userData as { id: string }).id : null;
        setSelected(id);
      };
      renderer.domElement.addEventListener("pointerdown", onDown);
      renderer.domElement.addEventListener("pointerup", onUp);

      size();
      view("front"); // always opens on the front; the Feet button is one tap away (Tevin, Dec 10)
      paint();
      setStatus("ready");
      cleanup = () => {
        if (raf) cancelAnimationFrame(raf);
        ro.disconnect();
        controls.dispose();
        renderer.domElement.removeEventListener("pointerdown", onDown);
        renderer.domElement.removeEventListener("pointerup", onUp);
        scene.traverse((o) => {
          const m = o as InstanceType<typeof THREE.Mesh>;
          m.geometry?.dispose();
          (m.material as InstanceType<typeof THREE.Material> | undefined)?.dispose?.();
        });
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => !disposed && setStatus("nogl"));
    return () => { disposed = true; cleanup(); api.current = null; };
  }, [model, fused, fusedBefore, before, statesBefore, states, devs, spots, offsets, findings]);
  useEffect(() => { api.current?.setMorph(morph); }, [morph, status]);

  useEffect(() => { api.current?.setLayer(layer); }, [layer, status]);
  useEffect(() => { api.current?.select(selected); }, [selected, status]);
  useEffect(() => { api.current?.setPanel(panel); }, [panel, status]);
  useEffect(() => { api.current?.setWalk(walk); }, [walk, status]);
  useEffect(() => { api.current?.pickSpot(spot); }, [spot, status]);

  const info = selected ? { name: selected.startsWith("ribs") ? `Rib cage, ${selected.split("-")[1]}` : muscleName(selected), note: states[selected] } : null;
  const spotInfo = spot ? spots.find((p) => spotId(p) === spot) : null;
  const depthNote = fused?.from.depth !== "side";

  return (
    <div className="overlay body3d" role="dialog" aria-modal="true" aria-label="Muscles and skeleton in 3D">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Posture check · 3D</p>
          <h2>{comparing ? "Before and after" : walk.on ? "Walking" : "Muscles and skeleton"}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="body3d-stage" ref={host}>
        {status === "loading" && <p className="body3d-msg muted">Building your figure…</p>}
        {status === "nogl" && <p className="body3d-msg">3D can't run in this browser (WebGL is off). Open the app in your phone's browser to see it.</p>}
        {info && !walk.on && (
          <div className="body3d-info" role="status">
            <strong>{info.name}</strong>
            {info.note ? <span className={`body3d-tag ${info.note.state}`}>{info.note.state === "tight" ? "Likely tight" : "Likely weak"}</span> : null}
            {info.note && <span className="muted">{info.note.why}</span>}
            <button className="link-btn" onClick={() => setSelected(null)}>Clear</button>
          </div>
        )}
        {spotInfo && panel === "pain" && !walk.on && (
          <div className="body3d-info" role="status">
            <strong>{spotInfo.name}</strong>
            <span className="muted">{spotInfo.why}</span>
            <button className="link-btn" onClick={() => setSpot(null)}>Clear</button>
          </div>
        )}
      </div>
      {walk.on && status === "ready" && (
        <div className="body3d-gait" aria-live="polite">
          {devs.length ? devs.map((d) => (
            <p key={d.text} className={caption.includes(d) ? "on" : ""}>{d.text}</p>
          )) : <p className="on">Nothing in your checks changes how you walk: this is a typical step, carrying your standing posture.</p>}
        </div>
      )}
      <div className="body3d-controls">
        {comparing && before && (
          <div className="body3d-morph" role="group" aria-label="Before and after">
            <div className="body3d-morph-ends">
              <button className={morph === 0 ? "chip on" : "chip"} aria-pressed={morph === 0} onClick={() => { setMorphPlay(false); setMorph(0); }}>{before.label}</button>
              <button className="chip" onClick={() => setMorphPlay(!morphPlay)}>{morphPlay ? "Stop" : "Play change"}</button>
              <button className={morph === 1 ? "chip on" : "chip"} aria-pressed={morph === 1} onClick={() => { setMorphPlay(false); setMorph(1); }}>{before.afterLabel}</button>
            </div>
            <input type="range" min={0} max={100} value={Math.round(morph * 100)} aria-label={`Blend from ${before.label} to ${before.afterLabel}`}
              onChange={(e) => { setMorphPlay(false); setMorph(Number(e.target.value) / 100); }} />
          </div>
        )}
        {!comparing && <div className="body3d-row" role="group" aria-label="Pose">
          <button className={!walk.on ? "chip on" : "chip"} aria-pressed={!walk.on} onClick={() => setWalk({ ...walk, on: false })}>Standing</button>
          <button className={walk.on ? "chip on" : "chip"} aria-pressed={walk.on} onClick={() => setWalk({ ...walk, on: true, playing: true })}>Walking</button>
          {walk.on && <>
            <button className="chip" onClick={() => setWalk({ ...walk, playing: !walk.playing })}>{walk.playing ? "Pause" : "Play"}</button>
            <button className={walk.slow ? "chip on" : "chip"} aria-pressed={walk.slow} onClick={() => setWalk({ ...walk, slow: !walk.slow })}>Slow</button>
            <button className={walk.work ? "chip on" : "chip"} aria-pressed={walk.work} onClick={() => setWalk({ ...walk, work: !walk.work })}>Working muscles</button>
            {devs.length > 0 && <button className={walk.amp > 1 ? "chip on" : "chip"} aria-pressed={walk.amp > 1} onClick={() => setWalk({ ...walk, amp: walk.amp > 1 ? 1 : 2.5 })}>Exaggerate</button>}
          </>}
        </div>}
        <div className="body3d-row" role="group" aria-label="Turn to">
          {(["front", "side", "back", "feet"] as ViewName[]).map((v) => (
            <button key={v} className="chip" onClick={() => api.current?.view(v)}>{v[0].toUpperCase() + v.slice(1)}</button>
          ))}
          <span className="body3d-sep" aria-hidden="true" />
          {(["both", "muscles", "skeleton"] as Layer[]).map((l) => (
            <button key={l} className={layer === l ? "chip on" : "chip"} aria-pressed={layer === l} onClick={() => setLayer(l)}>
              {l === "both" ? "Both" : l === "muscles" ? "Muscles" : "Skeleton"}
            </button>
          ))}
        </div>
        <div className="body3d-tabs" role="tablist" aria-label="Details">
          {([["muscles", "Muscles"], ["bones", "Bone offsets"], ["pain", "Pain and causes"]] as [Panel, string][]).map(([p, label]) => (
            <button key={p} role="tab" aria-selected={panel === p} className={panel === p ? "body3d-tab on" : "body3d-tab"} onClick={() => setPanel(p)}>{label}</button>
          ))}
        </div>

        {panel === "muscles" && (flagged.length > 0 ? (
          (["tight", "weak"] as const).filter((st) => flagged.some(([, n]) => n.state === st)).map((st) => (
            <section key={st} aria-label={st === "tight" ? "Likely tight" : "Likely weak"}>
              <h3 className="body3d-h"><span className={`body3d-dot ${st}`} aria-hidden="true" /> {st === "tight" ? "Likely tight: stretch and release" : "Likely weak: strengthen"}</h3>
              <ul className="body3d-legend">
                {flagged.filter(([, n]) => n.state === st).map(([id]) => (
                  <li key={id}>
                    <button className={selected === id ? "body3d-item on" : "body3d-item"} aria-pressed={selected === id} onClick={() => setSelected(selected === id ? null : id)}>
                      {muscleName(id)}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        ) : (
          <p className="muted">Nothing flagged in this check, so every muscle shows neutral.</p>
        ))}

        {panel === "bones" && (
          <section aria-label="Bone offsets">
            <p className="muted body3d-note">Where your bones sit compared with the reference body scaled to your size{heightIn ? "" : " (add your height in Settings for true centimetres)"}. Amber lines in the standing view run from where the bone would sit to where yours does.</p>
            {roughViews.length > 0 && (
              <p className="banner subtle">
                Your {roughViews.join(" and ")} check{roughViews.length === 1 ? " was" : "s were"} saved before the app kept the photo's joint positions, so bone offsets from {roughViews.length === 1 ? "it" : "them"} would be guesses. Retake {roughViews.length === 1 ? "that view" : "those views"} to measure.
              </p>
            )}
            {roughViews.length === 0 && <ul className="body3d-offsets">
              {offsets.map((o) => {
                const was = comparing ? offsetsBefore.find((x) => x.id === o.id) : undefined;
                const show = (x: typeof o) => x.show ?? `${x.value === 0 ? "0" : x.value} ${x.unit}`;
                return (
                <li key={o.id} className={o.severity && o.severity !== "ok" ? `flag ${o.severity}` : ""}>
                  <span>{o.label}</span>
                  <strong className="mono">{was && show(was) !== show(o) ? `${show(was)} → ${show(o)}` : show(o)}</strong>
                  <span className="muted">{o.text}</span>
                </li>
                );
              })}
            </ul>}
            {depthNote && <p className="muted body3d-note">Add a side check to measure head, shoulder and hip position front to back.</p>}
            {fused?.from.lateral === "model" && <p className="muted body3d-note">Add a front or back check to measure left–right offsets.</p>}
          </section>
        )}

        {panel === "pain" && (effects.length > 0 ? (
          <>
            {effects.map((e) => (
              <section key={e.key + e.label} className="body3d-effect" aria-label={e.label}>
                <h3 className="body3d-h"><span className={`body3d-dot sev-${e.severity}`} aria-hidden="true" /> {e.label}</h3>
                <p className="body3d-sub">Can lead to pain at</p>
                <ul className="body3d-legend">
                  {e.spots.map((p) => (
                    <li key={spotId(p)}>
                      <button className={spot === spotId(p) ? "body3d-item on" : "body3d-item"} aria-pressed={spot === spotId(p)} onClick={() => setSpot(spot === spotId(p) ? null : spotId(p))}>
                        <span className="body3d-pain-dot" aria-hidden="true" /> {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="body3d-sub">Common causes</p>
                <ul className="body3d-causes">{e.causes.map((c) => <li key={c}>{c}</li>)}</ul>
              </section>
            ))}
            <p className="muted body3d-note">These are places this pattern often shows up, not a diagnosis. Sharp pain, pain that spreads down an arm or leg, or numbness or tingling: see a physio or doctor.</p>
          </>
        ) : (
          <p className="muted">Nothing flagged, so no pain areas to watch for from this check.</p>
        ))}

        <p className="muted body3d-note">
          White dashed lines: a plumb line straight up from between your ankles, and level lines at shoulder and hip height. Amber: your own shoulder and hip lines, and dots at the middle of your head, shoulders and hips. Drag to turn, pinch to zoom, tap a muscle to name it. A real anatomy model posed on your joints:
          {" "}{fused ? `left–right from your ${fused.from.lateral === "model" ? "(no front check yet)" : `${fused.from.lateral} check`}, forward–back from ${fused.from.depth === "side" ? "your side check" : "a neutral stance (add a side check to see it)"}` : "loading"}
          {fused && fused.tilt > 0 ? `, ${fused.tilt}° of phone tilt levelled out` : ""}. Arms are shown relaxed when standing.
          {walk.on ? " Walking is a simulation: a typical step, plus the changes your findings are commonly linked with. Muscles glow orange while they work in a typical step; ones flagged weak glow less." : ""} Colours show likely patterns, not a diagnosis.
        </p>
        <p className="muted body3d-credit">Anatomy: BodyParts3D, © 2008 Life Science Integrated Database Center, CC BY-SA 2.1 Japan.</p>
      </div>
    </div>
  );
}
