import { useData } from "../data/store";
import { howLesson } from "../engine/learn";
import { useOpenLearn } from "../screens/Learn";

/** TD-6: "How" on every exercise opens its Learn card. */
export function HowLink({ exerciseId }: { exerciseId: string }) {
  const { state } = useData();
  const open = useOpenLearn();
  const lesson = howLesson(state.lessons, exerciseId);
  if (!lesson) return null;
  return (
    <button className="link-btn how-link" onClick={() => open(lesson.id)} aria-label={`How: ${lesson.title}`}>
      How
    </button>
  );
}
