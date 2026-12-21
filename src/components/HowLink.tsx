import { useState } from "react";
import { useData } from "../data/store";
import { howLesson } from "../engine/learn";
import { useOpenLearn } from "../screens/Learn";
import { exerciseInfo, STYLE_CUE, STYLE_LABEL, type ExerciseInfo } from "../data/exerciseLibrary";
import { AREA_LABEL } from "../engine/foundation";
import { DialogKeys } from "./DialogKeys";
import { CloseIcon } from "./Icons";
import { QualityTag } from "./Brand";
import "./HowLink.css";

/**
 * "How" on every exercise and Correct drill (TD-6, library Dec 21): opens its How sheet from the exercise library
 * (setup, do, counts, stop, why, what it does, muscles, qualities, ladder steps), with its Learn card when it has one.
 * An exercise with neither shows nothing.
 */
export function HowLink({ exerciseId }: { exerciseId: string }) {
  const { state } = useData();
  const open = useOpenLearn();
  const [shown, setShown] = useState(false);
  const info = exerciseInfo(exerciseId);
  const lesson = howLesson(state.lessons, exerciseId);
  if (!info && !lesson) return null;
  const label = info ? `How: ${info.name}` : `How: ${lesson!.title}`;
  return (
    <>
      <button className="link-btn how-link" onClick={() => (info ? setShown(true) : open(lesson!.id))} aria-label={label}>
        How
      </button>
      {shown && info && (
        <HowSheet
          info={info}
          variation={stateVariation(state.exercises, exerciseId)}
          lessonTitle={lesson?.title}
          onLesson={lesson ? () => { setShown(false); open(lesson.id); } : undefined}
          onClose={() => setShown(false)}
        />
      )}
    </>
  );
}

function stateVariation(exercises: { id: string; state: { method: string; variation?: string } }[], id: string): string | null {
  const s = exercises.find((e) => e.id === id)?.state;
  return s && s.method === "bodyweight" ? s.variation ?? null : null;
}

export function HowSheet({ info, variation, lessonTitle, onLesson, onClose }: {
  info: ExerciseInfo;
  variation?: string | null;
  lessonTitle?: string;
  onLesson?: () => void;
  onClose: () => void;
}) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="how-h">
      <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          <p className="eyebrow">{STYLE_LABEL[info.style]} · {AREA_LABEL[info.area]}{info.where !== "both" ? ` · ${info.where}` : ""}</p>
          <h2 id="how-h">{info.name}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body scroll how">
        <p className="how-style">{STYLE_CUE[info.style]}</p>
        <dl className="how-list">
          <dt>Setup</dt><dd>{info.setup}</dd>
          <dt>Do</dt><dd>{info.do}</dd>
          <dt>Counts when</dt><dd>{info.rep}</dd>
          <dt>Stop if</dt><dd>{info.stop}</dd>
        </dl>
        {info.dose && (
          <dl className="how-list">
            <dt>Before training</dt><dd>{info.dose.before}</dd>
            <dt>After training</dt><dd>{info.dose.after}</dd>
          </dl>
        )}
        {info.steps && (
          <>
            <p className="eyebrow">Ladder steps, easier to harder</p>
            <ol className="how-steps">
              {info.steps.map((s) => <li key={s}>{s}</li>)}
            </ol>
            {variation && <p className="muted">Your step now: {variation}</p>}
          </>
        )}
        <p className="eyebrow">Why it's in your plan</p>
        <p>{info.why}</p>
        <p className="eyebrow">What it does</p>
        <p>{info.does}</p>
        <p className="eyebrow">Muscles</p>
        <p>{info.muscles.join(", ")}</p>
        <div className="how-tags" aria-label="Qualities">
          {info.qualities.map((q) => <QualityTag key={q} quality={q} />)}
        </div>
        <p className="muted">Pain rule: train only where pain stays at 2/10 or less; above 3/10, stop.</p>
        {onLesson && <button onClick={onLesson}>Learn card: {lessonTitle}</button>}
      </div>
    </div>
  );
}
