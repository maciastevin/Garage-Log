const base = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const PersonIcon = () => (
  <svg {...base}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
);
export const TodayIcon = () => (
  <svg {...base}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /><circle cx="12" cy="15" r="1.5" fill="currentColor" /></svg>
);
export const PlanIcon = () => (
  <svg {...base}><path d="M4 6h10M4 12h16M4 18h7" /></svg>
);
export const ChartIcon = () => (
  <svg {...base}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
export const ListIcon = () => (
  <svg {...base}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>
);
export const CheckIcon = () => (
  <svg {...base}><path d="M5 12.5l4.5 4.5L19 7" /></svg>
);
export const ChevronLeft = () => (
  <svg {...base}><path d="M15 6l-6 6 6 6" /></svg>
);
export const ChevronRight = () => (
  <svg {...base}><path d="M9 6l6 6-6 6" /></svg>
);
export const CloseIcon = () => (
  <svg {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>
);
export const FuelIcon = () => (
  <svg {...base}><circle cx="13" cy="12" r="7" /><path d="M4 3v6a2 2 0 002 2v10M4 3v4M8 3v4" /></svg>
);
export const LockIcon = () => (
  <svg {...base} width={16} height={16}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
);
export const CameraIcon = () => (
  <svg {...base}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
);
export const MenuIcon = () => (
  <svg {...base}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const NoteIcon = () => (
  <svg {...base}><path d="M5 5h14v10H10l-4 4v-4H5z" /><path d="M9 9h6M9 12h4" /></svg>
);
export const BookIcon = () => (
  <svg {...base}><path d="M5 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H5zM19 5h-4a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h4z" /></svg>
);
export const BodyIcon = () => (
  <svg {...base}><circle cx="12" cy="5" r="2" /><path d="M7 9h10M12 9v6l-3 6M12 15l3 6" /></svg>
);
export const SpineIcon = () => (
  <svg {...base}><path d="M12 3v18M9 6h6M9 10h6M9 14h6M9 18h6" /></svg>
);
