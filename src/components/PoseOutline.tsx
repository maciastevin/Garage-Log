import type { Pose } from "../data/model";

/**
 * BD-2: the same dashed pose outline every time, so photo sets line up. The outline itself comes from the shared
 * posture package; the tips are Garage Log's (photo sets).
 */
export { PoseOutline } from "@sunbranch/posture-check/react";

export const POSE_TIPS: Record<Pose, string> = {
  front: "Face the camera, arms a hand's width from your sides, feet hip-width.",
  side: "Turn right, arms relaxed at your sides, stand tall.",
  back: "Back to the camera, same stance as the front photo.",
};
