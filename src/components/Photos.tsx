import { DialogKeys } from "./DialogKeys";
import { useEffect, useState } from "react";
import { POSES, type LogEntry, type Pose } from "../data/model";
import { useData } from "../data/store";
import { formatDay, localToday } from "../engine/dates";
import { photoDue, photoNotePrompt, photoSets } from "../engine/photos";
import { mcpErrorText, DRIVE } from "../lib/mcp";
import { driveViewUrl, ensurePhotosFolder, loadPhoto, shrinkImage, uploadPhoto } from "../lib/photos";
import { ClaudeLabel } from "./Brand";
import { CloseIcon, LockIcon } from "./Icons";
import { PoseOutline, POSE_TIPS } from "./PoseOutline";
import { CameraSheet } from "./Camera";

/** GL-7: the line every photo screen shows. */
export function LockLine() {
  return (
    <p className="lock-line">
      <LockIcon /> Only in your Google Drive · "Garage Log Photos"
    </p>
  );
}

/** One Drive photo, blurred until tapped (BD-4). Falls back to a Drive link if it can't load. */
export function DrivePhoto({ fileId, pose, blur = true }: { fileId: string; pose: Pose; blur?: boolean }) {
  const { runtime } = useData();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(!blur);
  useEffect(() => {
    const mcp = runtime?.mcp;
    if (!mcp) return setFailed(true);
    let live = true;
    let made: string | null = null;
    loadPhoto(mcp, fileId)
      .then((b) => {
        if (!live) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [fileId, runtime]);

  if (failed)
    return (
      <a className="photo-tile missing" href={driveViewUrl(fileId)} target="_blank" rel="noreferrer">
        <span className="mono">{pose}</span>
        <span className="muted">Open in Drive</span>
      </a>
    );
  return (
    <button className={shown ? "photo-tile" : "photo-tile blurred"} onClick={() => setShown(!shown)} aria-label={shown ? `Hide ${pose} photo` : `Show ${pose} photo`}>
      {url ? <img src={url} alt={`${pose} progress photo`} /> : <span className="mono muted">Loading</span>}
      <span className="photo-pose mono">{pose}</span>
    </button>
  );
}

/** BD-2: take front, side and back with the same pose outline, then save all three to Drive. */
export function PhotoCapture({ onClose }: { onClose: () => void }) {
  const { runtime, state, actions } = useData();
  const [i, setI] = useState(0);
  const [shots, setShots] = useState<Partial<Record<Pose, { blob: Blob; url: string }>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [shooting, setShooting] = useState(false);
  const pose = POSES[i];
  const shot = shots[pose];
  const allTaken = POSES.every((p) => shots[p]);

  useEffect(() => () => Object.values(shots).forEach((s) => s && URL.revokeObjectURL(s.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(file: Blob | undefined) {
    if (!file) return;
    const blob = await shrinkImage(file);
    setShots((s) => {
      if (s[pose]) URL.revokeObjectURL(s[pose]!.url);
      return { ...s, [pose]: { blob, url: URL.createObjectURL(blob) } };
    });
  }

  async function save() {
    const mcp = runtime?.mcp;
    if (!mcp) return setErr("Open Garage Log inside Claude to save photos to Google Drive.");
    setErr(null);
    try {
      setBusy("Finding your photos folder…");
      const folderId = await ensurePhotosFolder(mcp, state.settings.photosFolderId);
      if (folderId !== state.settings.photosFolderId) await actions.saveSettings({ photosFolderId: folderId });
      const date = localToday();
      const photos: Partial<Record<Pose, string>> = {};
      for (const p of POSES) {
        setBusy(`Saving ${p}…`);
        photos[p] = await uploadPhoto(mcp, folderId, `${date} ${p}.jpg`, shots[p]!.blob);
      }
      await actions.addLog({ date, kind: "photo-set", title: "Progress photos", photos });
      onClose();
    } catch (e) {
      setErr(mcpErrorText(e, DRIVE));
      setBusy(null);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Progress photos">
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">Photo {i + 1} of 3</p>
          <h2>{pose}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll">
        <LockLine />
        <div className="pose-steps">
          {POSES.map((p, k) => (
            <button key={p} aria-pressed={k === i} className={k === i ? "chip on" : shots[p] ? "chip done-chip" : "chip"} onClick={() => setI(k)}>
              {shots[p] ? "✓ " : ""}
              {p}
            </button>
          ))}
        </div>
        <div className="viewfinder">
          {shot ? <img src={shot.url} alt={`${pose} photo`} /> : <div className="viewfinder-empty" />}
          <PoseOutline pose={pose} />
        </div>
        <p className="muted">{POSE_TIPS[pose]} Same spot and light each time; match the outline.</p>
        {shooting && (
          <CameraSheet
            eyebrow={`Photo ${i + 1} of 3`}
            title={pose}
            overlay={<PoseOutline pose={pose} />}
            onClose={() => setShooting(false)}
            onPhoto={async (blob) => {
              await pick(blob);
              setShooting(false);
            }}
          />
        )}
        {err && <p className="error">{err}</p>}
        {busy ? (
          <p className="mono muted">{busy}</p>
        ) : allTaken ? (
          <>
            <button className="primary big" onClick={save}>Save to Drive</button>
            <button className="link-btn" onClick={() => setShooting(true)}>Retake {pose}</button>
          </>
        ) : shot ? (
          <div className="actions">
            <button className="primary big" onClick={() => setI(Math.min(2, i + 1))}>Next: {POSES[Math.min(2, i + 1)]}</button>
            <button className="link-btn" onClick={() => setShooting(true)}>Retake</button>
          </div>
        ) : (
          <button className="primary big" onClick={() => setShooting(true)}>Take {pose} photo</button>
        )}
      </div>
    </div>
  );
}

/** BD-2..BD-5 on the Body screen: reminder, sets, compare two dates, Claude's notes. */
export function PhotosSection() {
  const { state, runtime, actions } = useData();
  const today = localToday();
  const sets = photoSets(state.logs);
  const every = state.settings.targets?.photoEveryDays ?? 14;
  const due = photoDue(state.logs, today, every);
  const [capturing, setCapturing] = useState(false);
  const [a, setA] = useState<string>("");
  const [b, setB] = useState<string>("");
  const [asking, setAsking] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const first = sets[0];
  const latest = sets[sets.length - 1];
  const left = sets.find((s) => s.id === a) ?? first;
  const right = sets.find((s) => s.id === b) ?? latest;

  async function askClaude(set: LogEntry) {
    const sample = runtime?.sample;
    const mcp = runtime?.mcp;
    if (!sample || !mcp || !first || set.id === first.id) return;
    setAsking(set.id);
    setErr(null);
    try {
      const imgs: Blob[] = [];
      for (const s of [first, set]) for (const p of POSES) if (s.photos?.[p]) imgs.push(await loadPhoto(mcp, s.photos[p]!));
      const r = await sample(photoNotePrompt(formatDay(first.date, false), formatDay(set.date, false)), { images: imgs, modelTier: "default", cache: false });
      await actions.updateLog(set.id, { claudeNote: { text: r.text.trim().slice(0, 600), status: "pending", comparedWith: first.id } });
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setErr(code === "rate_limited" ? "Claude is busy. Try again in a minute." : code === "not_granted" ? "Allow Claude for Garage Log to get photo notes." : "Couldn't get a note from Claude.");
    } finally {
      setAsking(null);
    }
  }

  return (
    <article className="card">
      <div className="row-between">
        <p className="eyebrow">Progress photos · every {every} days</p>
        {due.lastDate && <span className="mono muted">{due.due ? "due" : `next ${formatDay(due.nextDate, false)}`}</span>}
      </div>
      <h2 style={{ fontSize: "var(--fs-xl)", marginTop: 4 }}>{sets.length ? `${sets.length} set${sets.length === 1 ? "" : "s"}` : "No photos yet"}</h2>
      <LockLine />
      {due.due ? (
        // Posture's "Check my posture" is Body's one amber button (page review, Dec 17).
        <button className="big" onClick={() => setCapturing(true)}>Take photo set</button>
      ) : (
        <button onClick={() => setCapturing(true)}>Take a set anyway</button>
      )}

      {sets.length >= 2 && left && right && (
        <>
          <h3 className="sub">Compare</h3>
          <div className="compare-pick">
            <select value={left.id} onChange={(e) => setA(e.target.value)} aria-label="Earlier set">
              {sets.map((s) => <option key={s.id} value={s.id}>{formatDay(s.date, false)}</option>)}
            </select>
            <span className="mono muted">vs</span>
            <select value={right.id} onChange={(e) => setB(e.target.value)} aria-label="Later set">
              {sets.map((s) => <option key={s.id} value={s.id}>{formatDay(s.date, false)}</option>)}
            </select>
          </div>
          {POSES.map((p) => (
            <div className="compare-row" key={p}>
              {left.photos?.[p] ? <DrivePhoto fileId={left.photos[p]!} pose={p} /> : <span className="photo-tile missing" />}
              {right.photos?.[p] ? <DrivePhoto fileId={right.photos[p]!} pose={p} /> : <span className="photo-tile missing" />}
            </div>
          ))}
        </>
      )}

      {sets.length > 0 && <h3 className="sub">Sets</h3>}
      {[...sets].reverse().map((s) => (
        <div key={s.id} className="photo-set">
          <p className="mono muted">{formatDay(s.date)}</p>
          <div className="photo-row">
            {POSES.map((p) => (s.photos?.[p] ? <DrivePhoto key={p} fileId={s.photos[p]!} pose={p} /> : <span key={p} className="photo-tile missing" />))}
          </div>
          {s.claudeNote ? (
            <div className={s.claudeNote.status === "pending" ? "claude-box" : "note-box"}>
              {s.claudeNote.status === "pending" && <ClaudeLabel>Claude note</ClaudeLabel>}
              {editing === s.id ? (
                <>
                  <textarea className="note" rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <div className="actions">
                    <button className="primary" onClick={() => actions.updateLog(s.id, { claudeNote: { ...s.claudeNote!, text: draft.trim(), status: "confirmed" } }).then(() => setEditing(null))}>Save</button>
                    <button className="link-btn" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </>
              ) : (
                <>
                  <p>{s.claudeNote.text}</p>
                  {s.claudeNote.status === "pending" && (
                    <div className="actions">
                      <button className="primary" onClick={() => actions.updateLog(s.id, { claudeNote: { ...s.claudeNote!, status: "confirmed" } })}>Confirm</button>
                      <button onClick={() => { setDraft(s.claudeNote!.text); setEditing(s.id); }}>Edit</button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            runtime?.sample && first && s.id !== first.id && (
              <button className="link-btn" disabled={asking === s.id} onClick={() => askClaude(s)}>
                {asking === s.id ? "Claude is looking…" : `Ask Claude to compare with ${formatDay(first.date, false)}`}
              </button>
            )
          )}
        </div>
      ))}
      {err && <p className="error">{err}</p>}
      {capturing && <PhotoCapture onClose={() => setCapturing(false)} />}
    </article>
  );
}
