import { useEffect, useRef, useState } from "react";
import { beep } from "../lib/sound";

const R = 116;
const C = 2 * Math.PI * R;

/**
 * Countdown that survives the phone sleeping: it stores the end time, not a tick count.
 */
export function RestTimer({
  seconds,
  range,
  sound,
  nextLabel,
  onDone,
}: {
  seconds: number;
  range: [number, number];
  sound: boolean;
  nextLabel?: string;
  onDone: () => void;
}) {
  const [endAt, setEndAt] = useState(() => Date.now() + seconds * 1000);
  const [total, setTotal] = useState(seconds);
  const [now, setNow] = useState(Date.now());
  const fired = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const left = Math.max(0, Math.ceil((endAt - now) / 1000));
  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true;
      if (sound) beep();
      navigator.vibrate?.([200, 100, 200]);
    }
    if (left > 0) fired.current = false;
  }, [left, sound]);

  const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
  const frac = total > 0 ? left / total : 0;
  const shift = (d: number) => {
    setEndAt((e) => Math.max(Date.now(), e + d * 1000));
    setTotal((t) => Math.max(30, t + d));
  };

  return (
    <div className={left === 0 ? "rest ready" : "rest"}>
      <div className="rest-ring">
        <svg width="260" height="260" viewBox="0 0 260 260" aria-hidden="true">
          <circle className="ring-bg" cx="130" cy="130" r={R} fill="none" strokeWidth="14" />
          <circle
            className="ring-fg"
            cx="130"
            cy="130"
            r={R}
            fill="none"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
            transform="rotate(-90 130 130)"
          />
        </svg>
        <div className="rest-ring-text">
          <p className="rest-label">{left === 0 ? "Go" : "Rest"}</p>
          <p className="rest-clock" aria-live="off">{clock(left)}</p>
          <p className="mono muted">of {clock(total)} · target {range[0]}–{range[1]} min</p>
        </div>
      </div>
      <div className="actions center">
        <button onClick={() => shift(-30)}>−30 s</button>
        <button onClick={() => shift(30)}>+30 s</button>
      </div>
      {nextLabel && <p className="muted">{nextLabel}</p>}
      <button className="primary big" onClick={onDone}>{left === 0 ? "Start next set" : "Skip rest"}</button>
    </div>
  );
}
