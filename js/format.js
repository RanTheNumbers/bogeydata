// Display formatting for numbers and session dates.
export const fmt = (v, d = 0) => (v == null || !Number.isFinite(v) ? "–" : v.toFixed(d));
export const signed = (v, d = 1) => (v == null ? "–" : `${v > 0 ? "+" : ""}${v.toFixed(d)}`);
export const lr = (v) =>
  v == null ? "–" : Math.abs(v) < 0.5 ? "0" : `${Math.abs(v).toFixed(0)} ${v < 0 ? "L" : "R"}`;
export const asDate = (s) => new Date(s); // "YYYY-MM-DDTHH:MM" parses as local time
export const fmtShort = (s) =>
  asDate(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const fmtDay = (s) =>
  asDate(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const fmtTime = (s) =>
  asDate(s).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export const fmtLong = (s) =>
  asDate(s).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "player";
