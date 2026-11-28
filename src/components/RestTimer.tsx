import { useEffect, useRef, useState } from "react";
import { beep } from "../lib/sound";

/**
 * Countdown that survives the phone sleeping: it stores the end time, not a tick count.
 */
export function RestTimer({
  seconds,
  range,
  sound,
  onDone,
}: {
  seconds: number;
  range: [number, number];
  sound: boolean;
  onDone: () => void;
}) {
  const [endAt, setEndAt] = useState(() => Date.now() + seconds * 1000);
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

  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  const total = seconds;
  const pct = Math.min(100, ((total - left) / total) * 100);

  return (
    <div className={left === 0 ? "rest ready" : "rest"}>
      <p className="rest-label">{left === 0 ? "Go — next set" : "Rest"}</p>
      <p className="rest-clock" aria-live="off">{mm}:{ss}</p>
      <p className="muted">Target {range[0]}–{range[1]} min</p>
      <div className="meter-track"><div className="meter-fill" style={{ width: `${pct}%` }} /></div>
      <div className="actions center">
        <button onClick={() => setEndAt((e) => Math.max(Date.now(), e) + 30_000)}>+30 s</button>
        <button className="primary big" onClick={onDone}>{left === 0 ? "Start set" : "Skip rest"}</button>
      </div>
    </div>
  );
}
