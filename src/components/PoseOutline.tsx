import type { Pose } from "../data/model";

/**
 * BD-2: the same dashed pose outline every time, so photo sets line up.
 * Simple original silhouettes in a 100×200 box: front/back (arms slightly out), side (profile).
 */
const PATHS: Record<Pose, string> = {
  front:
    "M50 8 a11 12 0 1 1 -0.1 0 Z M38 32 Q50 36 62 32 L76 40 L84 84 L78 86 L68 50 L66 96 L64 140 L62 190 L53 190 L51 112 L49 112 L47 190 L38 190 L36 140 L34 96 L32 50 L22 86 L16 84 L24 40 Z",
  back:
    "M50 8 a11 12 0 1 1 -0.1 0 Z M38 32 Q50 30 62 32 L76 40 L84 84 L78 86 L68 50 L66 96 L64 140 L62 190 L53 190 L51 112 L49 112 L47 190 L38 190 L36 140 L34 96 L32 50 L22 86 L16 84 L24 40 Z M50 36 L50 92",
  side:
    "M48 8 a11 12 0 1 1 -0.1 0 Z M44 32 Q54 32 58 38 L60 60 L58 96 L60 140 L58 190 L48 190 L46 140 L42 96 L40 62 L42 40 Z M50 42 L54 70 L52 96",
};

export const POSE_TIPS: Record<Pose, string> = {
  front: "Face the camera, arms a hand's width from your sides, feet hip-width.",
  side: "Turn right, arms relaxed at your sides, stand tall.",
  back: "Back to the camera, same stance as the front photo.",
};

export function PoseOutline({ pose, className }: { pose: Pose; className?: string }) {
  return (
    <svg className={className ?? "pose-outline"} viewBox="0 0 100 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d={PATHS[pose]} fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="4 3" strokeLinejoin="round" />
    </svg>
  );
}
