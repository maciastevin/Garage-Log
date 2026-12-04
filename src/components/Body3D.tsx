import { useEffect, useMemo, useRef, useState } from "react";
import { fuseViews, muscleName, muscleStates, segmentTransforms, toScene, type FindingInput, type Vec3 } from "../engine/anatomy";
import { CloseIcon } from "./Icons";
import "./Body3D.css";

type Layer = "both" | "muscles" | "skeleton";
type ViewName = "front" | "side" | "back";

const COLORS = { bone: 0xe8e0d0, neutral: 0xb3705f, tight: 0xe0714f, weak: 0x6fa8e6 };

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

/**
 * 3D body view: a simplified skeleton and the main postural muscles placed on the joints MediaPipe estimated from the
 * photo, muscles coloured by what the posture findings suggest. three.js loads only when this opens.
 */
/** Saved 3D joints per view (each 99 numbers). */
export interface ViewWorlds { front?: number[]; back?: number[]; side?: number[] }

export function Body3D({ views, findings, onClose }: { views: ViewWorlds; findings: FindingInput[]; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setLayer: (l: Layer) => void; view: (v: ViewName) => void; select: (id: string | null) => void } | null>(null);
  const [layer, setLayer] = useState<Layer>("both");
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "nogl">("loading");
  const states = useMemo(() => muscleStates(findings), [findings]);
  const [model, setModel] = useState<AnatomyFile | null>(null);
  useEffect(() => { loadAnatomy().then(setModel).catch(() => setStatus("nogl")); }, []);
  // Each direction from the photo that sees it: left–right from the front, forward–back from the side.
  const fused = useMemo(() => model && fuseViews({
    front: views.front && toScene(views.front), back: views.back && toScene(views.back), side: views.side && toScene(views.side),
  }, model.joints), [model, views]);
  const flagged = Object.entries(states);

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
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 20);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3226, 1.1));
      const sun = new THREE.DirectionalLight(0xffffff, 1.4);
      sun.position.set(1.5, 3, 2.5);
      scene.add(sun);
      const back = new THREE.DirectionalLight(0xffffff, 0.5);
      back.position.set(-1.5, 1, -2.5);
      scene.add(back);

      const v3 = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2]);
      const file = model;
      const pts = fused.points;
      const moves = segmentTransforms(file.joints, pts);
      const hipMid = v3(pts[23]).add(v3(pts[24])).multiplyScalar(0.5);
      const shMid = v3(pts[11]).add(v3(pts[12])).multiplyScalar(0.5);
      const rightFlat = v3(pts[11]).sub(v3(pts[12])).setY(0).normalize();
      const fwdFlat = new THREE.Vector3().crossVectors(rightFlat, new THREE.Vector3(0, 1, 0)).normalize().negate();
      if (v3(pts[0]).sub(v3(pts[7]).add(v3(pts[8])).multiplyScalar(0.5)).dot(fwdFlat) < 0) fwdFlat.negate();

      const meshes: InstanceType<typeof THREE.Mesh>[] = [];
      for (const part of file.parts) {
        const note = part.kind === "muscle" ? states[part.id] : undefined;
        const q = new Int16Array(bytes(part.pos));
        const pos = new Float32Array(q.length);
        for (let n = 0; n < q.length; n++) pos[n] = q[n] * file.q;
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        g.setIndex(new THREE.BufferAttribute(part.i32 ? new Uint32Array(bytes(part.idx)) : new Uint16Array(bytes(part.idx)), 1));
        g.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({
          color: part.kind === "bone" ? COLORS.bone : note ? COLORS[note.state] : COLORS.neutral,
          roughness: part.kind === "bone" ? 0.5 : 0.62,
          metalness: 0,
          transparent: part.kind === "muscle",
          emissive: note ? COLORS[note.state] : 0x000000,
          emissiveIntensity: note ? 0.2 : 0,
        });
        const mesh = new THREE.Mesh(g, mat);
        const m = moves[part.seg] ?? moves.trunk;
        mesh.matrixAutoUpdate = false;
        mesh.matrix.fromArray(m);
        mesh.userData = { id: part.id, kind: part.kind };
        scene.add(mesh);
        meshes.push(mesh);
      }

      // Guides: a plumb line from between the ankles, and level lines at the shoulders and hips.
      const ankle = v3(pts[27]).add(v3(pts[28])).multiplyScalar(0.5);
      const top = Math.max(...pts.map((p) => p[1])) + 0.12;
      const guide = (a: InstanceType<typeof THREE.Vector3>, b: InstanceType<typeof THREE.Vector3>) => {
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0.75 }));
        line.computeLineDistances();
        scene.add(line);
      };
      guide(ankle.clone().setY(ankle.y - 0.05), ankle.clone().setY(top));
      for (const y of [shMid.y, hipMid.y]) {
        const c = new THREE.Vector3(ankle.x, y, ankle.z);
        guide(c.clone().addScaledVector(rightFlat, -0.32), c.clone().addScaledVector(rightFlat, 0.32));
      }
      const floor = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), new THREE.MeshBasicMaterial({ color: 0x2a2d33, transparent: true, opacity: 0.8 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(ankle.x, Math.min(...pts.map((p) => p[1])) - 0.02, ankle.z);
      scene.add(floor);

      const target = hipMid.clone().add(new THREE.Vector3(0, -0.05, 0));
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(target);
      controls.enablePan = false;
      controls.minDistance = 0.8;
      controls.maxDistance = 5;

      const render = () => renderer.render(scene, camera);
      controls.addEventListener("change", render);
      const view = (v: ViewName) => {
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
      const paint = () => {
        for (const m of meshes) {
          const { id, kind } = m.userData as { id: string; kind: string };
          m.visible = current === "both" || (current === "muscles" ? kind === "muscle" : kind === "bone");
          const mm = m.material as InstanceType<typeof THREE.MeshStandardMaterial>;
          if (kind === "muscle") {
            mm.opacity = current === "both" ? (states[id] ? 0.95 : 0.5) : 1;
            mm.depthWrite = mm.opacity === 1;
          }
          const sel = picked != null && id === picked;
          mm.emissive.setHex(sel ? 0xffffff : states[id] ? COLORS[states[id].state] : 0x000000);
          mm.emissiveIntensity = sel ? 0.35 : states[id] ? 0.18 : 0;
        }
        render();
      };
      api.current = {
        setLayer: (l) => { current = l; paint(); },
        view,
        select: (id) => { picked = id; paint(); },
      };

      // Tap a muscle or bone to name it (ignore drags).
      const ray = new THREE.Raycaster();
      let down: { x: number; y: number } | null = null;
      const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
      const onUp = (e: PointerEvent) => {
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
        const r = renderer.domElement.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
        const hit = ray.intersectObjects(meshes.filter((m) => m.visible), false)[0];
        const id = hit ? (hit.object.userData as { id: string }).id : null;
        setSelected(id);
      };
      renderer.domElement.addEventListener("pointerdown", onDown);
      renderer.domElement.addEventListener("pointerup", onUp);

      size();
      view("front");
      paint();
      setStatus("ready");
      cleanup = () => {
        ro.disconnect();
        controls.dispose();
        renderer.domElement.removeEventListener("pointerdown", onDown);
        renderer.domElement.removeEventListener("pointerup", onUp);
        for (const m of meshes) { m.geometry.dispose(); (m.material as InstanceType<typeof THREE.Material>).dispose(); }
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => !disposed && setStatus("nogl"));
    return () => { disposed = true; cleanup(); api.current = null; };
  }, [model, fused, states]);

  useEffect(() => { api.current?.setLayer(layer); }, [layer]);
  useEffect(() => { api.current?.select(selected); }, [selected]);

  const info = selected ? { name: selected.startsWith("vertebra") ? "Spine (vertebra)" : selected.startsWith("rib") ? "Rib cage" : muscleName(selected), note: states[selected] } : null;

  return (
    <div className="overlay body3d" role="dialog" aria-modal="true" aria-label="Muscles and skeleton in 3D">
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Posture check · 3D</p>
          <h2>Muscles and skeleton</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="body3d-stage" ref={host}>
        {status === "loading" && <p className="body3d-msg muted">Building your figure…</p>}
        {status === "nogl" && <p className="body3d-msg">3D can't run in this browser (WebGL is off). Open the app in your phone's browser to see it.</p>}
        {info && (
          <div className="body3d-info" role="status">
            <strong>{info.name}</strong>
            {info.note ? <span className={`body3d-tag ${info.note.state}`}>{info.note.state === "tight" ? "Likely tight" : "Likely weak"}</span> : null}
            {info.note && <span className="muted">{info.note.why}</span>}
            <button className="link-btn" onClick={() => setSelected(null)}>Clear</button>
          </div>
        )}
      </div>
      <div className="body3d-controls">
        <div className="body3d-row" role="group" aria-label="Turn to">
          {(["front", "side", "back"] as ViewName[]).map((v) => (
            <button key={v} className="chip" onClick={() => api.current?.view(v)}>{v[0].toUpperCase() + v.slice(1)}</button>
          ))}
        </div>
        <div className="body3d-row" role="group" aria-label="Show">
          {(["both", "muscles", "skeleton"] as Layer[]).map((l) => (
            <button key={l} className={layer === l ? "chip on" : "chip"} aria-pressed={layer === l} onClick={() => setLayer(l)}>
              {l === "both" ? "Both" : l === "muscles" ? "Muscles" : "Skeleton"}
            </button>
          ))}
        </div>
        <p className="muted body3d-note">
          Drag to turn, pinch to zoom, tap a muscle to name it. A real anatomy model posed on your joints:
          {" "}{fused ? `left–right from your ${fused.from.lateral === "model" ? "(no front check yet)" : `${fused.from.lateral} check`}, forward–back from ${fused.from.depth === "side" ? "your side check" : "a neutral stance (add a side check to see it)"}` : "loading"}
          {fused && fused.tilt > 0 ? `, ${fused.tilt}° of phone tilt levelled out` : ""}. Arms are shown relaxed.
          Colours show likely patterns, not a diagnosis.
        </p>
        {flagged.length > 0 ? (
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
        )}
        <p className="muted body3d-credit">Anatomy: BodyParts3D, © 2008 Life Science Integrated Database Center, CC BY-SA 2.1 Japan.</p>
      </div>
    </div>
  );
}
