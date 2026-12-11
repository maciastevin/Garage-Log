import { signed } from "../lib/units";
import { DialogKeys } from "./DialogKeys";
import { useEffect, useMemo, useState } from "react";
import { useData } from "../data/store";
import type { LogEntry } from "../data/model";
import { localToday, formatDay } from "../engine/dates";
import { combineShots, STEADY_SHOTS, variedText } from "../engine/postureSteady";
import { alignedBody, ghostBody, lerpBody } from "../engine/postureAlign";
import { analyzePosture, disagreesWithToday, DRILLS, feetFindings, limitText, priorities, type ArchShape, type Body, type FeetLook, type HeelLean, type PostureResult, type Pt, type Severity, type View } from "../engine/posture";
import { suggestFeet } from "../lib/feetLook";
import { checkDays, compareMoments, compareSummary, compareText, unmeasured, momentAt, momentFindings, momentWorlds, type CompareRow } from "../engine/compare";
import { decodePhoto, findBody, warmPose, type PoseSource } from "../lib/pose";
import { levelImage, packWorld, planeSource, type FindingInput } from "../engine/anatomy";
import { Body3D, type ViewWorlds } from "./Body3D";
import { CameraSheet } from "./Camera";
import { CloseIcon } from "./Icons";
import { PoseOutline } from "./PoseOutline";
import "./PostureCheck.css";
import { useLadder } from "./Foundation";
import { postureLinks, STAGE_LABEL } from "../engine/foundation";

/** How to stand for each view: the steps that make the lines mean something. */
const VIEWS: { view: View; label: string; hint: string; steps: string[] }[] = [
  {
    view: "front", label: "Front", hint: "Feet hip-width, arms hanging, eyes level. Stand as you normally do.",
    steps: [
      "Face the camera square on: toes and chest pointing at the phone.",
      "Feet hip-width apart (about two fists between your heels), toes pointing forward.",
      "Arms hang loose at your sides, a hand's width from your thighs so the camera can see your hips.",
      "Look at a point straight ahead at eye level. Don't tuck or lift the chin.",
    ],
  },
  {
    view: "side", label: "Side", hint: "Fully side-on, arms by your sides, ear visible, eyes level.",
    steps: [
      "Turn so your shoulder points at the camera. Your far shoulder should be hidden behind the near one.",
      "Feet hip-width, side by side (not one in front of the other), toes pointing straight ahead.",
      "Arms hang at your sides, slightly in front of the hips is fine. Don't cross them or put hands in pockets.",
      "Hair off the ear and neck, and look straight ahead at eye level.",
    ],
  },
  {
    view: "back", label: "Back", hint: "Same stance as the front, back to the camera, head level.",
    steps: [
      "Stand with your back to the camera, square on: heels pointing at the phone.",
      "Same stance as the front photo: feet hip-width, toes forward, arms hanging a hand's width from your sides.",
      "Hair tied up off the neck and shoulders.",
      "Look straight ahead at eye level, not down at the floor.",
    ],
  },
];

/** Before every photo, for any view. */
const SETTLE = [
  "Barefoot or flat shoes, on a hard, flat floor.",
  "Fitted clothes, or shorts and no shirt if you're comfortable. Baggy clothes hide your hips and knees.",
  "March on the spot for 5 steps, stop, take one normal breath out and let your body settle. Hold still there.",
  "Don't fix your posture for the photo: the point is to see how you really stand.",
];

const SEV_TEXT: Record<Severity, string> = { ok: "Looks good", mild: "Slightly off", notable: "Work on this" };

/** One photo of a view, measured. A check combines up to STEADY_SHOTS of these (steady reading). */
interface Shot { url: string; w: number; h: number; body: Body; result: PostureResult; source: PoseSource; world: number[] | null; image: number[] | null; roll: number | null }

type Stage =
  | { at: "intro" }
  | { at: "ready"; view: View }
  | { at: "camera"; view: View; shots?: Shot[] }
  | { at: "working"; view: View }
  | { at: "result"; view: View; shots: Shot[] }
  | { at: "error"; view: View; message: string; shots: Shot[] }
  | { at: "feet-ready" }
  | { at: "feet-camera" }
  | { at: "feet"; url: string | null; reading: boolean; suggested: FeetLook | null; note: string | null };

/** Posture check: photo → joints → lines over the photo → what's off → exercises. Only the numbers are saved. */
export function PostureCheck({ onClose }: { onClose: () => void }) {
  const { runtime } = useData();
  const [stage, setStage] = useState<Stage>({ at: "intro" });
  useEffect(() => { warmPose(); }, []);
  // Photo URLs live as long as the check that uses them: freed when the view changes or the check closes.
  const [urls] = useState(() => new Set<string>());
  useEffect(() => () => { for (const u of urls) URL.revokeObjectURL(u); }, [urls]);
  useEffect(() => { if (stage.at === "feet" && stage.url) urls.add(stage.url); }, [stage, urls]);

  /** Feet photo: shown back to you for rating; if Claude is available it suggests the rating first. */
  async function readFeet(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const sample = runtime?.sample ?? null;
    if (!sample) { setStage({ at: "feet", url, reading: false, suggested: null, note: null }); return; }
    setStage({ at: "feet", url, reading: true, suggested: null, note: null });
    try {
      const look = await suggestFeet(blob, sample);
      setStage({ at: "feet", url, reading: false, suggested: look, note: look ? null : "Claude couldn't see both heels clearly, so rate them yourself below (or retake from directly behind, phone on the floor)." });
    } catch {
      setStage({ at: "feet", url, reading: false, suggested: null, note: "Claude couldn't read the photo just now. Rate your feet yourself below." });
    }
  }

  /** Measures one photo and adds it to the photos already taken of this view (steady reading). */
  async function analyze(view: View, blob: Blob, before: Shot[]) {
    setStage({ at: "working", view });
    try {
      const img = await decodePhoto(blob);
      urls.add(img.src);
      const found = await findBody(img, runtime?.sample ?? null);
      if (!found) {
        setStage({ at: "error", view, shots: before, message: "No full body found in that photo. Step back so you're head to feet in the frame, in good light, and try again." });
        return;
      }
      const shot: Shot = { url: img.src, w: img.naturalWidth, h: img.naturalHeight, body: found.body, source: found.source, world: found.world ? packWorld(found.world) : null, image: found.image ?? null, roll: found.roll ?? null, result: analyzePosture(found.body, view, found.roll) };
      // A photo that measured nothing (bad set-up) is kept only so its photo and warnings show; combining skips it.
      setStage({ at: "result", view, shots: [...before, shot] });
    } catch (e) {
      setStage({ at: "error", view, shots: before, message: e instanceof Error ? e.message : "Something went wrong reading the photo." });
    }
  }

  if (stage.at === "feet-camera") {
    return (
      <CameraSheet
        title="Feet, from behind"
        eyebrow="Posture check"
        hint="Phone on the floor behind you. Both heels and calves in the frame."
        onPhoto={(blob) => readFeet(blob)}
        onClose={() => setStage({ at: "feet-ready" })}
        timer={10}
      />
    );
  }
  if (stage.at === "camera") {
    const before = stage.shots ?? [];
    const v = VIEWS.find((x) => x.view === stage.view)!;
    return (
      <CameraSheet
        title={`${v.label} view`}
        eyebrow="Posture check"
        hint={v.hint}
        overlay={<PoseOutline pose={stage.view} />}
        onPhoto={(blob) => analyze(stage.view, blob, before)}
        onClose={() => setStage(before.length ? { at: "result", view: stage.view, shots: before } : { at: "intro" })}
        timer={10}
      />
    );
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Posture check">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Body · alignment</p>
          <h2>Posture check</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll">
        {stage.at === "intro" && <Intro onPick={(view) => setStage({ at: "ready", view })} onFeet={() => setStage({ at: "feet-ready" })} />}
        {stage.at === "feet-ready" && <FeetReady onPhoto={() => setStage({ at: "feet-camera" })} onSkip={() => setStage({ at: "feet", url: null, reading: false, suggested: null, note: null })} onBack={() => setStage({ at: "intro" })} canRead={!!runtime?.sample} />}
        {stage.at === "feet" && <FeetResult key={stage.reading ? "r" : stage.suggested ? "s" : "m"} stage={stage} onRetake={() => setStage({ at: "feet-camera" })} onBack={() => setStage({ at: "intro" })} />}
        {stage.at === "ready" && <GetReady view={stage.view} onGo={() => setStage({ at: "camera", view: stage.view })} onBack={() => setStage({ at: "intro" })} />}
        {stage.at === "working" && (
          <div className="card posture-working" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>Finding your joints and measuring the lines. The first check takes a few seconds while the model loads.</p>
          </div>
        )}
        {stage.at === "error" && (
          <div className="card">
            <p>{stage.message}</p>
            <div className="actions">
              <button onClick={() => setStage({ at: "camera", view: stage.view, shots: stage.shots })}>Retake</button>
              {stage.shots.length > 0
                ? <button className="link-btn" onClick={() => setStage({ at: "result", view: stage.view, shots: stage.shots })}>Back to the photos you took</button>
                : <button className="link-btn" onClick={() => setStage({ at: "intro" })}>Back</button>}
            </div>
          </div>
        )}
        {stage.at === "result" && (
          <Result
            key={stage.view}
            stage={stage}
            onMore={() => setStage({ at: "camera", view: stage.view, shots: stage.shots })}
            onRetake={() => setStage({ at: "camera", view: stage.view })}
            onRetakeLast={() => setStage({ at: "camera", view: stage.view, shots: stage.shots.slice(0, -1) })}
            onNext={(view) => setStage({ at: "ready", view })}
          />
        )}
      </div>
    </div>
  );
}

function Intro({ onPick, onFeet }: { onPick: (v: View) => void; onFeet: () => void }) {
  const { state } = useData();
  const past = state.logs.filter((l) => l.kind === "posture" && l.posture).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <p>Take a photo standing relaxed and the app finds your joints, draws level and plumb lines over the photo, and shows what sits off and which exercises help.</p>
      <h3 className="posture-h">Set up the phone</h3>
      <ol className="posture-tips">
        <li>Prop it upright at about belly-button height, on a shelf or chair, or have someone hold it level.</li>
        <li>About 2.5 m (8 ft) away, in portrait, with your whole body in the frame and a little space above your head and below your feet.</li>
        <li>Check it's straight: a door frame or wall corner in the shot should look vertical.</li>
        <li>Plain wall behind you, light in front of you (not a bright window behind).</li>
      </ol>
      <h3 className="posture-h">Pick a view</h3>
      <div className="posture-views">
        {VIEWS.map((v) => (
          <button key={v.view} className="posture-view" onClick={() => onPick(v.view)}>
            <PoseOutline pose={v.view} className="posture-view-icon" />
            <span>{v.label}</span>
          </button>
        ))}
      </div>
      <article className="card posture-feet-entry">
        <div>
          <p className="eyebrow">Feet</p>
          <p>Your feet are the base of everything above them. Front and back photos measure how far each foot turns out; this close-up check looks at the arches and heels.</p>
        </div>
        <button onClick={onFeet}>Check my feet</button>
      </article>
      <p className="muted posture-note">Start with front and side. The photo stays on your phone: it's read on the device and only the measurements are saved. This is a screening aid, not a diagnosis. If something hurts, see a physical therapist.</p>
      {past.length > 0 && <History logs={past} />}
    </>
  );
}

function GetReady({ view, onGo, onBack }: { view: View; onGo: () => void; onBack: () => void }) {
  const v = VIEWS.find((x) => x.view === view)!;
  return (
    <>
      <div className="posture-ready-head">
        <PoseOutline pose={view} className="posture-view-icon" />
        <div>
          <p className="eyebrow">Get ready</p>
          <h3 className="posture-h">{v.label} view: how to stand</h3>
        </div>
      </div>
      <ol className="posture-tips">
        {v.steps.map((t) => <li key={t}>{t}</li>)}
      </ol>
      <h3 className="posture-h">Then settle</h3>
      <ol className="posture-tips">
        {SETTLE.map((t) => <li key={t}>{t}</li>)}
      </ol>
      <p className="muted posture-note">Use the 10-second timer to get into place. Take each view the same way every time so checks compare.</p>
      <div className="actions">
        <button className="primary" onClick={onGo}>Open camera</button>
        <button className="link-btn" onClick={onBack}>Back</button>
      </div>
    </>
  );
}

function History({ logs }: { logs: LogEntry[] }) {
  const { state } = useData();
  const [open, setOpen] = useState<LogEntry | null>(null);
  const [comparing, setComparing] = useState(false);
  const days = useMemo(() => checkDays(state.logs), [state.logs]);
  return (
    <section className="posture-history" aria-label="Past checks">
      {comparing && <Compare days={days} onClose={() => setComparing(false)} />}
      {open?.posture && (
        <Body3D
          views={{ ...latestWorlds(state.logs, open.date), ...(planeSource(open.posture) && open.posture.view !== "feet" ? { [open.posture.view]: planeSource(open.posture) } : {}) }}
          heightIn={state.settings.heightIn}
          findings={[...open.posture.findings.filter((f) => f.severity !== "ok"), ...otherViews(state.logs, open.posture.view, open.date)]}
          onClose={() => setOpen(null)}
        />
      )}
      <div className="posture-history-head">
        <h3>Past checks</h3>
        {days.length >= 2 && <button onClick={() => setComparing(true)}>Compare dates</button>}
      </div>
      <ul>
        {logs.slice(0, 8).map((l, i) => {
          const prev = logs.slice(i + 1).find((p) => p.posture!.view === l.posture!.view);
          const off = l.posture!.findings.filter((f) => f.severity !== "ok");
          return (
            <li key={l.id}>
              <span className="mono">{formatDay(l.date, false)} · {l.posture!.view}</span>
              <span>{off.length ? off.map((f) => `${f.label} ${f.value}${trend(f, prev?.posture?.findings)}`).join(", ") : "Nothing stood out"}</span>
              {(l.posture!.world || l.posture!.view === "feet") && <button className="link-btn posture-3d-link" onClick={() => setOpen(l)}>View in 3D</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const CHANGE_TEXT: Record<CompareRow["change"], string> = { better: "Better", worse: "Worse", same: "About the same", new: "New", gone: "Fixed", flipped: "Switched side", unmeasured: "Not compared" };

/** Before and after: pick two dates, see what moved, morph the 3D figure between them. */
function Compare({ days, onClose }: { days: string[]; onClose: () => void }) {
  const { state } = useData();
  const [from, setFrom] = useState(days[days.length - 1]);
  const [to, setTo] = useState(days[0]);
  const [show3d, setShow3d] = useState(false);
  const [shared, setShared] = useState<string | null>(null);
  const [a, b] = from <= to ? [from, to] : [to, from];
  const before = useMemo(() => momentAt(state.logs, a), [state.logs, a]);
  const after = useMemo(() => momentAt(state.logs, b), [state.logs, b]);
  const rows = useMemo(() => compareMoments(before, after), [before, after]);
  const wb = momentWorlds(before), wa = momentWorlds(after);
  const can3d = Object.keys(wb).length > 0 && Object.keys(wa).length > 0;
  const changed = rows.filter((r) => r.change !== "same" && r.change !== "unmeasured");
  const missing = unmeasured(before, after, (d) => formatDay(d, false));
  const steady = rows.filter((r) => r.change === "same");
  const day = (d: string) => formatDay(d, false);

  async function share() {
    const text = compareText(before, after, rows, day);
    try {
      if (navigator.share) { await navigator.share({ title: "Posture progress", text }); setShared("Shared."); return; }
    } catch { /* cancelled */ return; }
    try { await navigator.clipboard.writeText(text); setShared("Copied. Paste it in a message or note."); } catch { setShared("Couldn't copy here."); }
  }

  const row = (r: CompareRow) => (
    <li key={r.view + r.label} className={`posture-compare-row ch-${r.change}`}>
      <span className="posture-compare-label">{r.label} <span className="muted">· {r.view}</span></span>
      <span className="mono">{r.before?.value ?? "OK"} → {r.after?.value ?? (r.change === "gone" ? "OK" : "–")}</span>
      <span className="posture-compare-change">{CHANGE_TEXT[r.change]}{r.delta != null && r.change !== "same" ? ` (${signed(r.delta)}${r.unit})` : ""}</span>
    </li>
  );

  return (
    <div className="overlay posture-compare" role="dialog" aria-modal="true" aria-label="Compare posture checks">
        <DialogKeys onClose={onClose} />
      {show3d && (
        <Body3D
          views={wa}
          findings={momentFindings(after)}
          heightIn={state.settings.heightIn}
          before={{ views: wb, findings: momentFindings(before), label: day(a), afterLabel: day(b) }}
          onClose={() => setShow3d(false)}
        />
      )}
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Posture check</p>
          <h2>Before and after</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body">
        <div className="posture-compare-pick">
          <label>From
            <select value={from} onChange={(e) => setFrom(e.target.value)}>{days.map((d) => <option key={d} value={d}>{day(d)}</option>)}</select>
          </label>
          <label>To
            <select value={to} onChange={(e) => setTo(e.target.value)}>{days.map((d) => <option key={d} value={d}>{day(d)}</option>)}</select>
          </label>
        </div>
        {a === b ? <p className="muted">Pick two different dates.</p> : (<>
          <p className="posture-compare-summary">{compareSummary(rows)}</p>
          <p className="muted posture-note">Each date uses your latest front, side, back and feet check up to that day. Changes under 1° or 1% are within what a phone photo can tell apart, so they count as the same.</p>
          {can3d && <button className="posture-3d-btn primary" onClick={() => setShow3d(true)}>See the change in 3D</button>}
          {changed.length > 0 && (<><h3 className="posture-h">What changed</h3><ul className="posture-compare-list">{changed.map(row)}</ul></>)}
          {steady.length > 0 && (<><h3 className="posture-h">About the same</h3><ul className="posture-compare-list">{steady.map(row)}</ul></>)}
          {missing.map((m) => <p key={m.date} className="muted posture-note">Not measured on {m.date}: {m.views.join(", ")}. Take that view to compare it.</p>)}
          {changed.length + steady.length === 0 && <p className="muted">These dates share no newer check of the same view. Take a check of a view you've done before, then compare.</p>}
          <div className="actions">
            <button onClick={share}>Share summary</button>
          </div>
          {shared && <p className="muted posture-note" role="status">{shared}</p>}
        </>)}
      </div>
    </div>
  );
}

type AnyView = View | "feet";

/** Flagged findings from the latest saved check of each other view, so the 3D figure shows front, side and feet together. */
function otherViews(logs: LogEntry[], view: AnyView, before?: string): FindingInput[] {
  const out: FindingInput[] = [];
  for (const v of ["front", "side", "back", "feet"] as AnyView[]) {
    if (v === view) continue;
    const last = logs
      .filter((l) => l.kind === "posture" && l.posture?.view === v && (!before || l.date <= before))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
    if (last?.posture) out.push(...last.posture.findings.filter((f) => f.severity !== "ok"));
  }
  return out;
}

/** The latest saved 3D joints for each view (on or before a date), so the figure combines front and side. */
function latestWorlds(logs: LogEntry[], before?: string): ViewWorlds {
  const out: ViewWorlds = {};
  const sorted = logs
    .filter((l) => l.kind === "posture" && l.posture && planeSource(l.posture) && (!before || l.date <= before))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  for (const l of sorted) {
    const v = l.posture!.view;
    if (v !== "feet" && !out[v]) out[v] = planeSource(l.posture!);
  }
  return out;
}

/** "(was 3.4°)" when the same finding was measured last time. */
function trend(f: { key: string; label: string; value: string }, prev?: { key: string; label: string; value: string }[]): string {
  const p = prev?.find((x) => x.key === f.key && x.label === f.label);
  return p && p.value !== f.value ? ` (was ${p.value})` : "";
}

function Result({ stage, onMore, onRetake, onRetakeLast, onNext }: {
  stage: Extract<Stage, { at: "result" }>;
  onMore: () => void;
  onRetake: () => void;
  onRetakeLast: () => void;
  onNext: (v: View) => void;
}) {
  const { state, actions } = useData();
  const { view, shots } = stage;
  const last = shots[shots.length - 1];
  const steady = useMemo(() => combineShots(shots.map((s) => s.result)), [shots]);
  // The newest photo measured nothing: show it with its warnings so the set-up can be fixed, and retake it.
  const lastFailed = last.result.findings.length === 0;
  const shown = lastFailed || !steady ? last : shots[steady.shown];
  const result = lastFailed || !steady ? last.result : steady.result;
  const usedShots = steady?.used ?? 0;
  const [show3d, setShow3d] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [asked, setAsked] = useState(false);
  const work = useMemo(() => priorities([result]), [result]);
  // One group per finding; a drill already listed under an earlier finding isn't repeated.
  const groups = useMemo(() => {
    const seen = new Set<string>();
    return work
      .map((f) => ({ finding: f, drills: DRILLS[f.key].drills.filter((d) => !seen.has(d.name) && seen.add(d.name)) }))
      .filter((g) => g.drills.length > 0);
  }, [work]);
  const nextView: View | null = view === "front" ? "side" : view === "side" ? "back" : null;
  const spreadOf = (label: string) => steady?.lines.find((l) => l.label === label);
  // Last saved check of this view with photo landmarks: drawn faintly under this one.
  const prev = useMemo(
    () => state.logs.filter((l) => l.kind === "posture" && l.posture?.view === view && l.posture.image).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0],
    [state.logs, view],
  );
  const warmOn = !!state.settings.postureWarmup;

  async function save() {
    await actions.addLog({
      date: localToday(),
      kind: "posture",
      title: `Posture check · ${view}`,
      note: (work.length ? work.map((f) => `${f.label}: ${f.detail} (${f.value})`).join(" ") : "Nothing stood out.") + (usedShots > 1 ? ` Middle of ${usedShots} photos.` : ""),
      posture: {
        view,
        source: shown.source,
        findings: result.findings.map(({ key, label, severity, value, detail }) => {
          const sp = usedShots > 1 ? spreadOf(label)?.spread : undefined;
          return { key, label, severity, value, detail, ...(sp != null ? { spread: sp } : {}) };
        }),
        ...(shown.world ? { world: shown.world } : {}),
        // Saved level, so the 3D figure and the next check's "last check" lines don't need the feet to level them.
        ...(shown.image ? { image: levelImage(shown.image, shown.roll != null && Math.abs(shown.roll) <= 8 ? shown.roll : 0), levelled: true } : {}),
        roll: shown.roll,
        ...(shown.result.nearSide ? { nearSide: shown.result.nearSide } : {}),
        cameraTilt: result.cameraTilt,
        ...(result.warnings.length ? { warnings: result.warnings } : {}),
        ...(usedShots > 1 ? { shots: usedShots } : {}),
      },
    });
    setSaved(true);
  }

  async function askClaude() {
    const lines = work.map((f) => `- ${f.label} (${view}): ${f.detail} ${f.value}, ${f.severity}`).join("\n");
    await actions.addRequest(`Posture check (${view} view) found:\n${lines}\nPlease add corrective work for these to my plan (warm-ups or mobility days), and say what to drop if it's too much.`);
    setAsked(true);
  }

  return (
    <>
      {show3d && shown.world && (
        <Body3D views={{ ...latestWorlds(state.logs), [view]: planeSource({ world: shown.world, image: shown.image ? levelImage(shown.image, shown.roll != null && Math.abs(shown.roll) <= 8 ? shown.roll : 0) : undefined, levelled: !!shown.image }) }} heightIn={state.settings.heightIn} findings={[...work, ...otherViews(state.logs, view)]} onClose={() => setShow3d(false)} />
      )}
      <PhotoLines shot={shown} result={result} view={view} focus={focus} prevImage={lastFailed ? undefined : prev?.posture?.image} prevDate={prev?.date} />
      {usedShots > 1 && !lastFailed && <p className="muted posture-note">Showing photo {steady!.shown + 1} of {shots.length}: the one closest to the middle reading.</p>}
      {shown.world && result.findings.length > 0 && (
        <button className="posture-3d-btn" onClick={() => setShow3d(true)}>See muscles and skeleton in 3D</button>
      )}
      {shown.source === "claude" && <p className="muted posture-note">Joints placed by Claude from the photo (on-device detection couldn't start). Treat the numbers as rough.</p>}
      {result.cameraTilt > 0 && <p className="muted posture-note">Corrected {result.cameraTilt}° of phone tilt using the door frame and wall edges behind you.</p>}
      {result.warnings.map((w) => <p key={w} className="banner subtle">{w}</p>)}
      {(() => {
        // Your two sides read differently (Dec 9 photo test: 14–15° one side, 23° the other): compare like with like.
        const lastSide = view === "side" ? state.logs.filter((l) => l.kind === "posture" && l.posture?.view === "side" && l.posture.nearSide).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0]?.posture?.nearSide : undefined;
        const now = shown.result.nearSide;
        return !lastFailed && lastSide && now && lastSide !== now ? (
          <p className="banner subtle">Your last side check showed your {lastSide} side; this one shows your {now} side. Your two sides can read differently, so turn the same side to the camera each time to compare checks.</p>
        ) : null;
      })()}
      {!lastFailed && (() => {
        // Same view, same day, very different reading: the setup changed, not the body.
        const today = localToday();
        const earlier = state.logs.filter((l) => l.kind === "posture" && l.date === today && l.posture?.view === view && l.posture.findings).map((l) => ({ findings: l.posture!.findings! }));
        const off = disagreesWithToday(earlier, result.findings);
        return off.length ? (
          <p className="banner subtle">
            This doesn't match your earlier {view} check today ({off.map((o) => `${o.label.toLowerCase()} ${o.before} then ${o.now}`).join("; ")}). Bodies don't change that fast: retake standing on the same spot, same distance, phone level at hip height, and save the one that's set up right.
          </p>
        ) : null;
      })()}

      {lastFailed ? (
        <div className="actions posture-actions">
          <button className="primary" onClick={onRetakeLast}>Retake this photo</button>
          {usedShots > 0 && <p className="muted posture-note">Your other {usedShots === 1 ? "photo is" : `${usedShots} photos are`} kept.</p>}
        </div>
      ) : (<>
      <SteadyCard used={usedShots} varied={steady?.varied ?? []} onMore={onMore} />
      <section aria-label="What the lines show">
        <h3 className="posture-h">{work.length ? `${work.length} thing${work.length === 1 ? "" : "s"} to work on` : "Nothing stood out"}</h3>
        <ul className="posture-findings">
          {result.findings.map((f) => {
            const sp = usedShots > 1 ? spreadOf(f.label) : undefined;
            return (
              <li key={f.key + f.label}>
                <button className={`posture-finding sev-${f.severity}${focus === f.label ? " on" : ""}`} onClick={() => setFocus(focus === f.label ? null : f.label)} aria-pressed={focus === f.label}>
                  <span className="posture-finding-head">
                    <span>{f.label}</span>
                    <span className="mono">{f.value}{sp && sp.spread > 0 ? <span className={`posture-spread${sp.varied ? " varied" : ""}`}> ±{Math.round(sp.spread * 5) / 10}</span> : null}</span>
                  </span>
                  <span className="posture-finding-detail">{f.detail}</span>
                  <span className="posture-sev">{SEV_TEXT[f.severity]} <span className="posture-limit">· {limitText(f.key)}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="muted posture-note">Tap a row to highlight its line on the photo.{usedShots > 1 ? " ± is half the gap between your photos' readings." : ""}</p>
      </section>

      {work.length > 0 && (
        <section aria-label="Exercises to help">
          <h3 className="posture-h">Exercises to help</h3>
          <p className="muted posture-note">Three times a week is enough. The posture warm-up puts the most important ones at the start of every workout. Re-check in 4 weeks.</p>
          {groups.map((g) => (
            <div key={g.finding.key + g.finding.label} className="posture-group">
              <h4>{g.finding.label}</h4>
              <p className="muted">{DRILLS[g.finding.key].why}</p>
              <ul className="posture-drills">
                {g.drills.map((d) => (
                  <li key={d.name}>
                    <span className="posture-drill-head"><strong>{d.name}</strong><span className="mono">{d.dose}</span></span>
                    <span className="muted">{d.cue}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      <PostureLadder findings={work} />
      <div className="actions posture-actions">
        <button className="primary" disabled={saved} onClick={save}>{saved ? "Saved" : "Save this check"}</button>
        {work.length > 0 && !warmOn && <button onClick={() => actions.saveSettings({ postureWarmup: true })}>Add to my warm-ups</button>}
        {work.length > 0 && <button disabled={asked} onClick={askClaude}>{asked ? "Saved for Claude" : "Ask Claude to add to my plan"}</button>}
        {nextView && <button onClick={() => onNext(nextView)}>Take {nextView} view</button>}
        <button className="link-btn" onClick={onRetake}>Start this view over</button>
      </div>
      {work.length > 0 && warmOn && <p className="muted posture-note" role="status">Posture warm-up is on: once saved, these drills start your next workouts. Turn it off in Plan.</p>}
      </>)}
      {asked && <p className="muted posture-note">Saved as a note for Claude. Plan changes go in at the next review, or say "check the Garage Log" in chat.</p>}
    </>
  );
}

/** Steady reading: asks for more photos of the view, and says plainly when they disagree. */
function SteadyCard({ used, varied, onMore }: { used: number; varied: import("../engine/postureSteady").SteadyLine[]; onMore: () => void }) {
  const more = used < STEADY_SHOTS;
  if (!more && !varied.length) {
    return <p className="muted posture-note posture-steady-ok">Steady reading: the middle of {used} photos. Each line keeps the reading in the middle, so one off photo can't move it.</p>;
  }
  return (
    <article className={`card posture-steady${varied.length ? " varied" : ""}`}>
      <p className="eyebrow">Steady reading · photo {used} of {STEADY_SHOTS}</p>
      {varied.length > 0 ? (
        <p>Your photos disagree: {varied.map(variedText).join("; ")}. That's the set-up moving, not your body. {more ? "Take another and the middle reading wins." : "The middle reading is kept; next time mark where your feet go and keep the phone in the same spot."}</p>
      ) : (
        <p>One photo can read a few degrees off from how you really stand. Step out, march 5 steps, settle, and take {STEADY_SHOTS - used} more: each line keeps the middle reading.</p>
      )}
      {more && <button className={varied.length ? "primary" : ""} onClick={onMore}>Take photo {used + 1}</button>}
    </article>
  );
}

/** The photo with its lines, plus two optional layers: the last check (faint) and the aligned figure (animated). */
function PhotoLines({ shot, result, view, focus, prevImage, prevDate }: { shot: Shot; result: PostureResult; view: View; focus: string | null; prevImage?: number[]; prevDate?: string }) {
  const [showPrev, setShowPrev] = useState(false);
  const [showAligned, setShowAligned] = useState(false);
  const ghost = useMemo(() => ghostBody(prevImage, shot.body), [prevImage, shot.body]);
  const target = useMemo(() => alignedBody(shot.body, view), [shot.body, view]);
  const t = useTween(showAligned);
  const moving = showAligned ? lerpBody(shot.body, target, t) : null;
  const sev = new Map(result.findings.map((f) => [f.label, f.severity] as const));
  return (
    <>
      <figure className="posture-figure">
        <img src={shot.url} alt={`Your ${view} photo with alignment lines`} />
        <Overlay w={shot.w} h={shot.h} body={shot.body} result={shot.result} sev={sev} focus={focus} ghost={showPrev ? ghost : null} aligned={moving} />
      </figure>
      {result.findings.length > 0 && (
        <div className="posture-layers" role="group" aria-label="Extra lines on the photo">
          {ghost && <button className={showPrev ? "chip on" : "chip"} aria-pressed={showPrev} onClick={() => setShowPrev(!showPrev)}>Last check{prevDate ? ` · ${formatDay(prevDate, false)}` : ""}</button>}
          <button className={showAligned ? "chip on" : "chip"} aria-pressed={showAligned} onClick={() => setShowAligned(!showAligned)}>Show aligned</button>
        </div>
      )}
      {showPrev && ghost && <p className="muted posture-note">Faint lines: your last {view} check, scaled to this photo and lined up at the feet.</p>}
      {showAligned && <p className="muted posture-note">The coloured figure moves your joints to where the lines would be on target. It's a picture of the goal, not a measurement.</p>}
    </>
  );
}

/** 0 → 1 over about a second when switched on, then holds (no motion when the phone asks for reduced motion). */
function useTween(on: boolean): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) { setT(0); return; }
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setT(1); return; }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const x = Math.min(1, (now - start) / 1100);
      setT(x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return t;
}

const FEET_STEPS = [
  "Bare feet on a hard, flat floor, with shorts on or trousers rolled to the knee.",
  "Stand the phone upright on the floor about 1 m (3 ft) behind you, leaning on a shoe or a wall, lens low.",
  "Stand as you normally do, feet hip-width, both heels and calves in the frame. March 5 steps on the spot, stop and settle.",
  "Don't lift your arches or grip with your toes for the photo.",
];

function FeetReady({ onPhoto, onSkip, onBack, canRead }: { onPhoto: () => void; onSkip: () => void; onBack: () => void; canRead: boolean }) {
  return (
    <>
      <p className="eyebrow">Get ready</p>
      <h3 className="posture-h">Feet check: heels and arches from behind</h3>
      <ol className="posture-tips">{FEET_STEPS.map((t) => <li key={t}>{t}</li>)}</ol>
      <p className="muted posture-note">
        {canRead
          ? "This photo is different from the standing checks: it's sent to Claude to read your arches and heels, then you confirm or correct what it suggests. It isn't saved; only your rating is."
          : "The photo is shown back to you so you can rate your arches and heels with the guide. It isn't saved or sent anywhere; only your rating is."}
      </p>
      <div className="actions">
        <button className="primary" onClick={onPhoto}>Open camera</button>
        <button onClick={onSkip}>Rate without a photo</button>
        <button className="link-btn" onClick={onBack}>Back</button>
      </div>
    </>
  );
}

const ARCH_CHOICES: [ArchShape, string][] = [["flat", "Flat"], ["low", "Low"], ["neutral", "Normal"], ["high", "High"]];
const HEEL_CHOICES: [HeelLean, string][] = [["in", "Leans in"], ["straight", "Straight"], ["out", "Leans out"]];

function FeetResult({ stage, onRetake, onBack }: { stage: Extract<Stage, { at: "feet" }>; onRetake: () => void; onBack: () => void }) {
  const { state, actions } = useData();
  const [look, setLook] = useState<FeetLook>(stage.suggested ?? { left: { arch: "neutral", heel: "straight" }, right: { arch: "neutral", heel: "straight" } });
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const [asked, setAsked] = useState(false);
  const [show3d, setShow3d] = useState(false);
  const findings = useMemo(() => feetFindings(look), [look]);
  const work = findings.filter((f) => f.severity !== "ok");
  const groups = useMemo(() => {
    const seen = new Set<string>();
    return work.map((f) => ({ finding: f, drills: DRILLS[f.key].drills.filter((d) => !seen.has(d.name) && seen.add(d.name)) })).filter((g) => g.drills.length > 0);
  }, [work]);
  const set = (side: "left" | "right", patch: Partial<FeetLook["left"]>) => { setLook({ ...look, [side]: { ...look[side], ...patch } }); setTouched(true); setSaved(false); };
  const stored = findings.map(({ key, label, severity, value, detail }) => ({ key, label, severity, value, detail }));

  async function save() {
    await actions.addLog({
      date: localToday(), kind: "posture", title: "Posture check · feet",
      note: work.length ? work.map((f) => `${f.label}: ${f.detail}`).join(" ") : "Arches hold and heels stand straight.",
      posture: { view: "feet", source: stage.suggested && !touched ? "claude" : "you", findings: stored, feet: look },
    });
    setSaved(true);
  }
  async function askClaude() {
    await actions.addRequest(`Feet check found:\n${work.map((f) => `- ${f.label}: ${f.detail} (${f.value}), ${f.severity}`).join("\n")}\nPlease add foot and ankle work for these to my plan (warm-ups or mobility days), and say what to drop if it's too much.`);
    setAsked(true);
  }

  return (
    <>
      {show3d && <Body3D views={latestWorlds(state.logs)} heightIn={state.settings.heightIn} findings={[...work, ...otherViews(state.logs, "feet")]} onClose={() => setShow3d(false)} />}
      {stage.url && <figure className="posture-figure posture-feet-photo"><img src={stage.url} alt="Your feet from behind" /></figure>}
      {stage.reading && (
        <div className="card posture-working" role="status">
          <span className="spinner" aria-hidden="true" />
          <p>Claude is reading your arches and heels.</p>
        </div>
      )}
      {stage.note && <p className="banner subtle">{stage.note}</p>}
      {!stage.reading && (<>
        <h3 className="posture-h">{stage.suggested ? "Claude's read: check it and correct it" : "Rate each foot"}</h3>
        <ul className="posture-tips posture-feet-guide">
          <li><strong>Arch:</strong> standing, slide a finger under the inner edge of your foot. Can't get under: flat. Fingertip only: low. Up to the first knuckle: normal. Further: high.</li>
          <li><strong>Heel:</strong> {stage.url ? "in the photo, follow" : "have someone look from behind, or use a mirror, and follow"} the Achilles tendon down to the floor. Bowing toward the other foot, with the inner ankle bulging: leans in. Bowing outward: leans out.</li>
        </ul>
        {(["left", "right"] as const).map((side) => (
          <fieldset key={side} className="posture-foot">
            <legend>{side === "left" ? "Left foot" : "Right foot"}</legend>
            <div className="posture-foot-row" role="group" aria-label={`${side} arch`}>
              <span className="posture-foot-label">Arch</span>
              {ARCH_CHOICES.map(([v, label]) => (
                <button key={v} className={look[side].arch === v ? "chip on" : "chip"} aria-pressed={look[side].arch === v} onClick={() => set(side, { arch: v })}>{label}</button>
              ))}
            </div>
            <div className="posture-foot-row" role="group" aria-label={`${side} heel`}>
              <span className="posture-foot-label">Heel</span>
              {HEEL_CHOICES.map(([v, label]) => (
                <button key={v} className={look[side].heel === v ? "chip on" : "chip"} aria-pressed={look[side].heel === v} onClick={() => set(side, { heel: v })}>{label}</button>
              ))}
            </div>
          </fieldset>
        ))}

        <section aria-label="What it means">
          <h3 className="posture-h">{work.length ? `${work.length} thing${work.length === 1 ? "" : "s"} to work on` : "Nothing stood out"}</h3>
          <ul className="posture-findings">
            {findings.map((f) => (
              <li key={f.label}>
                <div className={`posture-finding sev-${f.severity}`}>
                  <span className="posture-finding-head"><span>{f.label}</span><span className="mono">{f.value}</span></span>
                  <span className="posture-finding-detail">{f.detail}</span>
                  <span className="posture-sev">{SEV_TEXT[f.severity]}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <button className="posture-3d-btn" onClick={() => setShow3d(true)}>See your foot muscles in 3D</button>

        {work.length > 0 && (
          <section aria-label="Exercises to help">
            <h3 className="posture-h">Exercises to help</h3>
            <p className="muted posture-note">Barefoot, three times a week, for example in your warm-up. Feet change slowly: re-check in 6 weeks.</p>
            {groups.map((g) => (
              <div key={g.finding.key + g.finding.label} className="posture-group">
                <h4>{g.finding.label}</h4>
                <p className="muted">{DRILLS[g.finding.key].why}</p>
                <ul className="posture-drills">
                  {g.drills.map((d) => (
                    <li key={d.name}>
                      <span className="posture-drill-head"><strong>{d.name}</strong><span className="mono">{d.dose}</span></span>
                      <span className="muted">{d.cue}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
        <div className="actions posture-actions">
          <button className="primary" disabled={saved} onClick={save}>{saved ? "Saved" : "Save this check"}</button>
          {work.length > 0 && <button disabled={asked} onClick={askClaude}>{asked ? "Saved for Claude" : "Ask Claude to add to my plan"}</button>}
          <button className="link-btn" onClick={onRetake}>{stage.url ? "Retake" : "Take a photo"}</button>
          <button className="link-btn" onClick={onBack}>Back</button>
        </div>
        {asked && <p className="muted posture-note">Saved as a note for Claude. Plan changes go in at the next review, or say "check the Garage Log" in chat.</p>}
        <p className="muted posture-note">A rating, not a measurement or a diagnosis. Foot pain that lasts, numbness, or a foot that has changed shape: see a podiatrist or physio.</p>
      </>)}
    </>
  );
}

const SEV_CLASS: Record<Severity, string> = { ok: "ok", mild: "mild", notable: "notable" };

const BONES: [keyof Body, keyof Body][] = [
  ["lShoulder", "rShoulder"], ["lHip", "rHip"], ["lShoulder", "lHip"], ["rShoulder", "rHip"],
  ["lHip", "lKnee"], ["lKnee", "lAnkle"], ["rHip", "rKnee"], ["rKnee", "rAnkle"], ["lEar", "rEar"],
];

/**
 * The drawing: faint skeleton, dashed plumb and level guides, and each finding's line in its severity colour
 * (sev: the combined grade when several photos were taken). ghost = last check, aligned = the moving target figure.
 */
function Overlay({ w, h, body, result, sev, focus, ghost, aligned }: { w: number; h: number; body: Body; result: PostureResult; sev: Map<string, Severity>; focus: string | null; ghost: Body | null; aligned: Body | null }) {
  const sw = Math.max(w, h) / 300; // stroke scales with the photo
  const vis = (p?: Pt) => !!p && (p.v ?? 1) >= 0.5;
  const joints = Object.values(body).filter(vis);
  const skeleton = (b: Body, cls: string, width: number, dash?: string) =>
    BONES.filter(([a, c]) => (cls === "pl-bone" ? !(a === "lEar") : true) && vis(b[a]) && vis(b[c])).map(([a, c], i) => (
      <line key={`${cls}${i}`} x1={b[a]!.x} y1={b[a]!.y} x2={b[c]!.x} y2={b[c]!.y} className={cls} strokeWidth={width} strokeDasharray={dash} />
    ));
  return (
    <svg className="posture-overlay" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {ghost && skeleton(ghost, "pl-ghost", sw * 1.4, `${sw * 2} ${sw * 2}`)}
      {skeleton(body, "pl-bone", sw)}
      {result.guides.map((g, i) => (
        <line key={`g${i}`} x1={g.a.x} y1={g.a.y} x2={g.b.x} y2={g.b.y} className={`pl-guide pl-${g.kind}`} strokeWidth={sw * 0.9} strokeDasharray={`${sw * 4} ${sw * 3}`} />
      ))}
      {result.findings.map((f) =>
        f.lines.map((l, i) => (
          <line
            key={f.key + f.label + i}
            x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y}
            className={`pl-find sev-${SEV_CLASS[sev.get(f.label) ?? "ok"]}${focus && focus !== f.label ? " dim" : ""}`}
            strokeWidth={sw * (focus === f.label ? 2.4 : 1.6)}
          />
        )),
      )}
      {joints.map((p, i) => <circle key={`j${i}`} cx={p.x} cy={p.y} r={sw * 2} className="pl-joint" strokeWidth={sw * 0.8} />)}
      {aligned && skeleton(aligned, "pl-aligned", sw * 1.8)}
      {aligned && Object.values(aligned).filter(vis).map((p, i) => <circle key={`a${i}`} cx={p.x} cy={p.y} r={sw * 1.6} className="pl-aligned-joint" />)}
    </svg>
  );
}

/** F2 "What this changes": the flagged findings by body area and what they mean on the ladder. */
function PostureLadder({ findings }: { findings: { key: string; label: string; severity: "ok" | "mild" | "notable" }[] }) {
  const today = localToday();
  const l = useLadder(today);
  const links = postureLinks(findings, l);
  if (!links.length) return null;
  return (
    <section className="callout posture-ladder" aria-label="What this changes">
      <p className="eyebrow">What this changes</p>
      {links.map((x) => (
        <div key={x.area}>
          <p><strong>{x.label}</strong> <span className={`fd-rung st${x.stage}`}>{x.stage} · {STAGE_LABEL[x.stage]}</span></p>
          <p className="muted">{x.findings.join(", ")}. {x.line}{x.retestOn ? ` Retest ${formatDay(x.retestOn, false)}.` : ""}</p>
        </div>
      ))}
      <p className="muted">Screening and tracking, not a diagnosis. Pain with any of these: see a physical therapist.</p>
    </section>
  );
}
