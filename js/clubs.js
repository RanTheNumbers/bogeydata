// Club codes as GSPro writes them, in bag order (longest to shortest).
export const CLUB_ORDER = [
  "DR",
  "W2",
  "W3",
  "W4",
  "W5",
  "W7",
  "W9",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "H7",
  "I1",
  "I2",
  "I3",
  "I4",
  "I5",
  "I6",
  "I7",
  "I8",
  "I9",
  "PW",
  "AW",
  "GW",
  "56",
  "SW",
  "LW",
  "PT",
];

const WEDGES = {
  PW: "Pitching Wedge",
  AW: "Approach Wedge",
  GW: "Gap Wedge",
  56: "56°", // Joe's 56-degree wedge; GSPro has no code for it, so his shots were relabeled
  SW: "Sand Wedge",
  LW: "Lob Wedge",
};

// Three families, each with its own color and marker shape on the fairway chart.
export const FAMILIES = [
  { id: "wood", label: "Woods and hybrids", shape: "triangle" },
  { id: "iron", label: "Irons", shape: "square" },
  { id: "wedge", label: "Wedges", shape: "circle" },
];

export function clubRank(code) {
  const i = CLUB_ORDER.indexOf(code);
  return i === -1 ? CLUB_ORDER.length : i;
}

export function compareClubs(a, b) {
  return clubRank(a) - clubRank(b) || a.localeCompare(b);
}

export function clubFamily(code) {
  if (code in WEDGES) return "wedge";
  if (code === "DR" || code[0] === "W" || code[0] === "H") return "wood";
  return "iron";
}

export function clubName(code) {
  if (code === "DR") return "Driver";
  if (code === "PT") return "Putter";
  if (WEDGES[code]) return WEDGES[code];
  const kind = { W: "Wood", H: "Hybrid", I: "Iron" }[code[0]];
  return kind && /^\d+$/.test(code.slice(1)) ? `${code.slice(1)} ${kind}` : code;
}

// The mark for each shot on the fairway chart: "D", "3W", "4H", "7", "PW", "56".
export function shortName(code) {
  if (code === "DR") return "D";
  if (code in WEDGES) return code;
  const kind = code[0];
  const n = code.slice(1);
  if (kind === "I") return n;
  if (kind === "W" || kind === "H") return `${n}${kind}`;
  return code;
}

// Putting is tracked by the launch monitor but its carry numbers are meaningless
// (GSPro reports over 1,000 yds), so putts never count anywhere.
export const isPutt = (shot) => shot.club === "PT";

// One color per club in view, handed out in bag order so neighboring clubs never share one.
// Checked against the dark fairway: every pair differs clearly to normal color vision.
export const CLUB_COLORS = [
  "#38b6ff",
  "#f5a02c",
  "#ff70d0",
  "#f0e050",
  "#9d7bff",
  "#f2f2f2",
  "#ff3535",
  "#3fe0a0",
];

export function clubColors(clubs) {
  const sorted = [...new Set(clubs)].sort(compareClubs);
  return new Map(sorted.map((c, i) => [c, CLUB_COLORS[i % CLUB_COLORS.length]]));
}
