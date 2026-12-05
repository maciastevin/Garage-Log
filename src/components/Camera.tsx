import { DialogKeys } from "./DialogKeys";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "./Icons";

/**
 * In-app camera: a live viewfinder (rear camera), shutter, Retake / Use photo.
 * When the live camera can't open (no permission inside the host app, no camera, old browser),
 * it falls back to the phone's own picker: "Open camera" (capture) and "Choose from photos".
 */
export function CameraSheet({
  title,
  eyebrow,
  hint,
  overlay,
  onPhoto,
  onClose,
  timer,
}: {
  title: string;
  eyebrow?: string;
  /** One line under the viewfinder, e.g. how to stand. */
  hint?: string;
  /** Drawn over the live view (e.g. a pose outline). */
  overlay?: ReactNode;
  onPhoto: (file: Blob) => void | Promise<void>;
  onClose: () => void;
  /** Seconds for a self-timer shutter (posture photos are taken alone with the phone propped up). */
  timer?: number;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const shootInput = useRef<HTMLInputElement>(null);
  const pickInput = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState<"starting" | "on" | "off">("starting");
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (count == null) return;
    if (count === 0) { setCount(null); snap(); return; }
    const t = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(t);
  }, [count]);

  useEffect(() => {
    let cancelled = false;
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md?.getUserMedia) {
      setLive("off");
      return;
    }
    md.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().catch(() => undefined);
        }
        setLive("on");
      })
      .catch(() => !cancelled && setLive("off"));
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  function snap() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && setShot({ blob: b, url: URL.createObjectURL(b) }), "image/jpeg", 0.9);
  }

  async function use(blob: Blob) {
    setBusy(true);
    try {
      stream.current?.getTracks().forEach((t) => t.stop());
      await onPhoto(blob);
    } finally {
      setBusy(false);
    }
  }

  const fromFile = (f: File | undefined) => {
    if (f) void use(f);
  };

  return (
    <div className="overlay camera-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <DialogKeys onClose={onClose} />
      <header className="overlay-head">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2>{title}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
      </header>
      <div className="overlay-body">
        <div className="viewfinder live">
          {shot ? (
            <img src={shot.url} alt="Photo just taken" />
          ) : (
            <video ref={video} playsInline muted autoPlay className={live === "on" ? "" : "hidden"} />
          )}
          {!shot && live !== "on" && (
            <div className="viewfinder-empty">
              <p className="muted">{live === "starting" ? "Opening camera…" : "The camera can't open inside this app. Use your phone's camera instead."}</p>
            </div>
          )}
          {!shot && overlay}
          {count != null && <div className="countdown" aria-live="assertive">{count}</div>}
        </div>
        {hint && !shot && <p className="camera-hint">{hint}</p>}

        {busy ? (
          <p className="mono muted">Saving…</p>
        ) : shot ? (
          <div className="actions">
            <button className="primary big" onClick={() => use(shot.blob)}>Use photo</button>
            <button onClick={() => setShot(null)}>Retake</button>
          </div>
        ) : live === "on" ? (
          <div className="shutter-row">
            <button className="shutter" onClick={snap} disabled={count != null} aria-label="Take photo"><span /></button>
            {timer && (
              count == null
                ? <button onClick={() => setCount(timer)}>Timer {timer} s</button>
                : <button onClick={() => setCount(null)}>Cancel timer</button>
            )}
          </div>
        ) : (
          live === "off" && <button className="primary big" onClick={() => shootInput.current?.click()}>Open camera</button>
        )}
        {!shot && !busy && (
          <button className="link-btn" onClick={() => pickInput.current?.click()}>Choose from your photos</button>
        )}
        <input ref={shootInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={pickInput} type="file" accept="image/*" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}
