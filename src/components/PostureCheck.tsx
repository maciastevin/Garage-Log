import { useEffect, useMemo, useState } from "react";
import { useData } from "../data/store";
import type { LogEntry } from "../data/model";
import { localToday, formatDay } from "../engine/dates";
import { analyzePosture, DRILLS, priorities, type Body, type Finding, type PostureResult, type Pt, type Severity, type View } from "../engine/posture";
import { decodePhoto, findBody, warmPose, type PoseSource } from "../lib/pose";
import { CameraSheet } from "./Camera";
import { CloseIcon } from "./Icons";
import { PoseOutline } from "./PoseOutline";
import "./PostureCheck.css";

const VIEWS: { view: View; label: string; tip: string }[] = [
  { view: "front", label: "Front", tip: "Face the camera, arms relaxed a hand's width from your sides, feet hip-width, looking straight ahead." },
  { view: "side", label: "Side", tip: "Turn so your side faces the camera, arms relaxed at your sides, hair off your ear." },
  { view: "back", label: "Back", tip: "Back to the camera, same stance as the front photo." },
];

const SEV_TEXT: Record<Severity, string> = { ok: "Looks good", mild: "Slightly off", notable: "Work on this" };

type Stage =
  | { at: "intro" }
  | { at: "camera"; view: View }
  | { at: "working"; view: View }
  | { at: "result"; view: View; url: string; w: number; h: number; body: Body; result: PostureResult; source: PoseSource }
  | { at: "error"; view: View; message: string };

/** Posture check: photo → joints → lines over the photo → what's off → exercises. Only the numbers are saved. */
export function PostureCheck({ onClose }: { onClose: () => void }) {
  const { runtime } = useData();
  const [stage, setStage] = useState<Stage>({ at: "intro" });
  useEffect(() => { warmPose(); }, []);
  useEffect(() => () => { if (stage.at === "result") URL.revokeObjectURL(stage.url); }, [stage]);

  async function analyze(view: View, blob: Blob) {
    setStage({ at: "working", view });
    try {
      const img = await decodePhoto(blob);
      const found = await findBody(img, runtime?.sample ?? null);
      if (!found) {
        URL.revokeObjectURL(img.src);
        setStage({ at: "error", view, message: "No full body found in that photo. Step back so you're head to feet in the frame, in good light, and try again." });
        return;
      }
      setStage({ at: "result", view, url: img.src, w: img.naturalWidth, h: img.naturalHeight, body: found.body, source: found.source, result: analyzePosture(found.body, view) });
    } catch (e) {
      setStage({ at: "error", view, message: e instanceof Error ? e.message : "Something went wrong reading the photo." });
    }
  }

  if (stage.at === "camera") {
    const v = VIEWS.find((x) => x.view === stage.view)!;
    return (
      <CameraSheet
        title={`${v.label} view`}
        eyebrow="Posture check"
        overlay={<PoseOutline pose={stage.view} />}
        onPhoto={(blob) => analyze(stage.view, blob)}
        onClose={() => setStage({ at: "intro" })}
        timer={10}
      />
    );
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Posture check">
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Body · alignment</p>
          <h2>Posture check</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll">
        {stage.at === "intro" && <Intro onPick={(view) => setStage({ at: "camera", view })} />}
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
              <button onClick={() => setStage({ at: "camera", view: stage.view })}>Retake</button>
              <button className="link-btn" onClick={() => setStage({ at: "intro" })}>Back</button>
            </div>
          </div>
        )}
        {stage.at === "result" && (
          <Result
            stage={stage}
            onRetake={() => setStage({ at: "camera", view: stage.view })}
            onNext={(view) => setStage({ at: "camera", view })}
          />
        )}
      </div>
    </div>
  );
}

function Intro({ onPick }: { onPick: (v: View) => void }) {
  const { state } = useData();
  const past = state.logs.filter((l) => l.kind === "posture" && l.posture).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <p>Take a photo standing relaxed and the app finds your joints, draws level and plumb lines over the photo, and shows what sits off and which exercises help.</p>
      <ol className="posture-tips">
        <li>Phone upright at hip height, about 2–3 m away, propped or held by someone else.</li>
        <li>Whole body in the frame, head to feet, on a flat floor.</li>
        <li>Fitted clothes or shorts and shirt off if you're comfortable; plain wall behind you.</li>
        <li>Stand the way you normally stand. Don't fix your posture for the photo.</li>
      </ol>
      <div className="posture-views">
        {VIEWS.map((v) => (
          <button key={v.view} className="posture-view" onClick={() => onPick(v.view)}>
            <PoseOutline pose={v.view} className="posture-view-icon" />
            <span>{v.label}</span>
          </button>
        ))}
      </div>
      <p className="muted posture-note">Start with front and side. The photo stays on your phone: it's read on the device and only the measurements are saved. This is a screening aid, not a diagnosis. If something hurts, see a physical therapist.</p>
      {past.length > 0 && <History logs={past} />}
    </>
  );
}

function History({ logs }: { logs: LogEntry[] }) {
  return (
    <section className="posture-history" aria-label="Past checks">
      <h3>Past checks</h3>
      <ul>
        {logs.slice(0, 8).map((l, i) => {
          const prev = logs.slice(i + 1).find((p) => p.posture!.view === l.posture!.view);
          const off = l.posture!.findings.filter((f) => f.severity !== "ok");
          return (
            <li key={l.id}>
              <span className="mono">{formatDay(l.date, false)} · {l.posture!.view}</span>
              <span>{off.length ? off.map((f) => `${f.label} ${f.value}${trend(f, prev?.posture?.findings)}`).join(", ") : "Nothing stood out"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** "(was 3.4°)" when the same finding was measured last time. */
function trend(f: { key: string; label: string; value: string }, prev?: { key: string; label: string; value: string }[]): string {
  const p = prev?.find((x) => x.key === f.key && x.label === f.label);
  return p && p.value !== f.value ? ` (was ${p.value})` : "";
}

function Result({ stage, onRetake, onNext }: {
  stage: Extract<Stage, { at: "result" }>;
  onRetake: () => void;
  onNext: (v: View) => void;
}) {
  const { actions } = useData();
  const { result, view } = stage;
  const [focus, setFocus] = useState<Finding | null>(null);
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

  async function save() {
    await actions.addLog({
      date: localToday(),
      kind: "posture",
      title: `Posture check · ${view}`,
      note: work.length ? work.map((f) => `${f.label}: ${f.detail} (${f.value})`).join(" ") : "Nothing stood out.",
      posture: { view, source: stage.source, findings: result.findings.map(({ key, label, severity, value, detail }) => ({ key, label, severity, value, detail })) },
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
      <figure className="posture-figure">
        <img src={stage.url} alt={`Your ${view} photo with alignment lines`} />
        <Overlay w={stage.w} h={stage.h} body={stage.body} result={result} focus={focus} />
      </figure>
      {stage.source === "claude" && <p className="muted posture-note">Joints placed by Claude from the photo (on-device detection couldn't start). Treat the numbers as rough.</p>}
      {result.warnings.map((w) => <p key={w} className="banner subtle">{w}</p>)}

      {result.findings.length === 0 ? (
        <div className="actions posture-actions">
          <button className="primary" onClick={onRetake}>Retake</button>
        </div>
      ) : (<>
      <section aria-label="What the lines show">
        <h3 className="posture-h">{work.length ? `${work.length} thing${work.length === 1 ? "" : "s"} to work on` : "Nothing stood out"}</h3>
        <ul className="posture-findings">
          {result.findings.map((f) => (
            <li key={f.key + f.label}>
              <button className={`posture-finding sev-${f.severity}${focus === f ? " on" : ""}`} onClick={() => setFocus(focus === f ? null : f)} aria-pressed={focus === f}>
                <span className="posture-finding-head">
                  <span>{f.label}</span>
                  <span className="mono">{f.value}</span>
                </span>
                <span className="posture-finding-detail">{f.detail}</span>
                <span className="posture-sev">{SEV_TEXT[f.severity]}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="muted posture-note">Tap a row to highlight its line on the photo.</p>
      </section>

      {work.length > 0 && (
        <section aria-label="Exercises to help">
          <h3 className="posture-h">Exercises to help</h3>
          <p className="muted posture-note">Three times a week is enough, for example as part of your warm-up. Re-check in 4 weeks.</p>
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
        {work.length > 0 && <button disabled={asked} onClick={askClaude}>{asked ? "Sent to Claude" : "Ask Claude to add to my plan"}</button>}
        {nextView && <button onClick={() => onNext(nextView)}>Take {nextView} view</button>}
        <button className="link-btn" onClick={onRetake}>Retake</button>
      </div>
      </>)}
      {asked && <p className="muted posture-note">Saved as a note for Claude. Plan changes go in at the next review, or say "check the Garage Log" in chat.</p>}
    </>
  );
}

const SEV_CLASS: Record<Severity, string> = { ok: "ok", mild: "mild", notable: "notable" };

/** The drawing: faint skeleton, dashed plumb and level guides, and each finding's line in its severity colour. */
function Overlay({ w, h, body, result, focus }: { w: number; h: number; body: Body; result: PostureResult; focus: Finding | null }) {
  const sw = Math.max(w, h) / 300; // stroke scales with the photo
  const bones: [Pt, Pt][] = [
    [body.lShoulder, body.rShoulder], [body.lHip, body.rHip], [body.lShoulder, body.lHip], [body.rShoulder, body.rHip],
    [body.lHip, body.lKnee], [body.lKnee, body.lAnkle], [body.rHip, body.rKnee], [body.rKnee, body.rAnkle],
  ];
  const vis = (p: Pt) => (p.v ?? 1) >= 0.5;
  const joints = Object.values(body).filter(vis);
  return (
    <svg className="posture-overlay" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {bones.filter(([a, b]) => vis(a) && vis(b)).map(([a, b], i) => (
        <line key={`b${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="pl-bone" strokeWidth={sw} />
      ))}
      {result.guides.map((g, i) => (
        <line key={`g${i}`} x1={g.a.x} y1={g.a.y} x2={g.b.x} y2={g.b.y} className={`pl-guide pl-${g.kind}`} strokeWidth={sw * 0.9} strokeDasharray={`${sw * 4} ${sw * 3}`} />
      ))}
      {result.findings.map((f) =>
        f.lines.map((l, i) => (
          <line
            key={f.key + f.label + i}
            x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y}
            className={`pl-find sev-${SEV_CLASS[f.severity]}${focus && focus !== f ? " dim" : ""}`}
            strokeWidth={sw * (focus === f ? 2.4 : 1.6)}
          />
        )),
      )}
      {joints.map((p, i) => <circle key={`j${i}`} cx={p.x} cy={p.y} r={sw * 2} className="pl-joint" strokeWidth={sw * 0.8} />)}
    </svg>
  );
}
