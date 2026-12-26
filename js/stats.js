// Pure math over shot records. No DOM, no clock.
import { compareClubs } from "./clubs.js?v=b4bba92d40";

export function mean(xs) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function sd(xs) {
  if (xs.length < 2) return null;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

const values = (shots, key) => shots.map((s) => s[key]).filter((v) => v != null);
const offlineYards = (shots) =>
  shots
    .map((s) => s.offline)
    .filter((v) => v != null)
    .map(Math.abs);

// Shot-pattern ellipse in yards. k = 2 standard deviations holds about 86% of shots
// for a normal 2D spread. Needs 3+ shots.
export const PATTERN_K = 2;

export function patternEllipse(shots, key = "carry", k = PATTERN_K) {
  const pts = shots.filter((s) => s.offline != null && s[key] != null);
  if (pts.length < 3) return null;
  const cx = mean(pts.map((p) => p.offline));
  const cy = mean(pts.map((p) => p[key]));
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of pts) {
    const dx = p.offline - cx;
    const dy = p[key] - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const n = pts.length - 1;
  [sxx, syy, sxy] = [sxx / n, syy / n, sxy / n];
  const tr = sxx + syy;
  const det = sxx * syy - sxy * sxy;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc;
  const l2 = Math.max(0, tr / 2 - disc);
  const angle = Math.abs(sxy) < 1e-9 ? (sxx >= syy ? 0 : Math.PI / 2) : Math.atan2(l1 - sxx, sxy);
  // Floor the narrow side at 1.5 yds so near-straight lines of shots still read as ovals.
  return { cx, cy, a: k * Math.sqrt(l1), b: Math.max(1.5, k * Math.sqrt(l2)), angle };
}

// Points around the ellipse, in yards, so any axis scaling draws it correctly.
export function ellipsePoints(e, steps = 72) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    const x = e.a * Math.cos(t);
    const y = e.b * Math.sin(t);
    out.push({
      x: e.cx + x * Math.cos(e.angle) - y * Math.sin(e.angle),
      y: e.cy + x * Math.sin(e.angle) + y * Math.cos(e.angle),
    });
  }
  return out;
}

export function groupByClub(shots) {
  const map = new Map();
  for (const s of shots) {
    if (!map.has(s.club)) map.set(s.club, []);
    map.get(s.club).push(s);
  }
  return new Map([...map.entries()].sort((a, b) => compareClubs(a[0], b[0])));
}

const AVG_KEYS = [
  "carry",
  "total",
  "clubSpeed",
  "ballSpeed",
  "smash",
  "launch",
  "aoa",
  "path",
  "backSpin",
  "offline",
  "peak",
];

export function clubSummary(club, shots) {
  const row = { club, n: shots.length };
  for (const k of AVG_KEYS) row[k] = mean(values(shots, k));
  // Offline averages the distance off the line either side, so left and right misses don't cancel.
  row.offline = mean(values(shots, "offline").map(Math.abs));
  row.carryMin = Math.min(...values(shots, "carry"));
  row.carryMax = Math.max(...values(shots, "carry"));
  row.totalMin = Math.min(...values(shots, "total"));
  row.totalMax = Math.max(...values(shots, "total"));
  row.clubSpeedMin = Math.min(...values(shots, "clubSpeed"));
  row.clubSpeedMax = Math.max(...values(shots, "clubSpeed"));
  return row;
}

export function clubTable(shots) {
  return [...groupByClub(shots)].map(([club, list]) => clubSummary(club, list));
}

// Metrics the progress chart can plot. "fn" turns one session's shots into a number.
export const PROGRESS_METRICS = [
  // best: the metric can also be shown for each session's best shots (see bestShots).
  { id: "carry", label: "Carry (yds)", digits: 0, best: true, fn: (s) => mean(values(s, "carry")) },
  { id: "total", label: "Total (yds)", digits: 0, best: true, fn: (s) => mean(values(s, "total")) },
  {
    id: "clubSpeed",
    label: "Clubhead speed (mph)",
    digits: 1,
    best: true,
    fn: (s) => mean(values(s, "clubSpeed")),
  },
  {
    id: "smash",
    label: "Smash factor",
    digits: 2,
    best: true,
    fn: (s) => mean(values(s, "smash")),
  },
  { id: "launch", label: "Launch angle (°)", digits: 1, fn: (s) => mean(values(s, "launch")) },
  { id: "aoa", label: "Attack angle (°)", digits: 1, fn: (s) => mean(values(s, "aoa")) },
  { id: "path", label: "Club path (°)", digits: 1, fn: (s) => mean(values(s, "path")) },
  { id: "backSpin", label: "Spin", digits: 0, fn: (s) => mean(values(s, "backSpin")) },
  { id: "peak", label: "Height (ft)", digits: 0, fn: (s) => mean(values(s, "peak")) },
  // Yards off line either way, so misses left and right do not cancel out.
  {
    id: "offline",
    label: "Offline (yds)",
    digits: 1,
    best: true,
    get: (shot) => (shot.offline == null ? null : Math.abs(shot.offline)),
    fn: (s) => mean(offlineYards(s)),
  },
];

// One point per session that has shots with this club ("all" for every club).
function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// A golfer's usual launch and spin with each club, from every shot he has logged.
// Medians, so a few bad strikes don't move them.
export function usualStrike(shots) {
  const out = new Map();
  for (const [club, list] of groupByClub(shots))
    out.set(club, {
      launch: median(values(list, "launch")),
      spin: median(values(list, "backSpin")),
    });
  return out;
}

// A clean strike launches no more than 4° below the club's usual launch and spins at
// least 75% of its usual spin. Thin and skulled shots fly low with little spin and fail.
export const CLEAN_LAUNCH_DROP = 4;
export const CLEAN_SPIN_SHARE = 0.75;
export function cleanStrike(shot, usual) {
  if (!usual) return true;
  const lowLaunch =
    usual.launch != null && shot.launch != null && shot.launch < usual.launch - CLEAN_LAUNCH_DROP;
  const lowSpin =
    usual.spin != null && shot.backSpin != null && shot.backSpin < usual.spin * CLEAN_SPIN_SHARE;
  return !lowLaunch && !lowSpin;
}

// A session's best shots: the longest carries among clean strikes with each club,
// a measure of what the golfer can do when swinging well.
// how: "3" keeps the 3 longest; "half" keeps the longest half of that club's shots in the
// session (rounded up). Fewer if a club has fewer clean strikes.
// usual: from usualStrike over all the golfer's shots.
export const BEST_N = 3;
export function bestShots(shots, usual = new Map(), how = "3") {
  return [...groupByClub(shots)].flatMap(([club, list]) =>
    list
      .filter((s) => s.carry != null && cleanStrike(s, usual.get(club)))
      .sort((a, b) => b.carry - a.carry)
      .slice(0, how === "half" ? Math.ceil(list.length / 2) : BEST_N),
  );
}

// Each club's best shot ever: the longest carry among clean strikes, one per club.
// shots: every shot the golfer has logged; usual: from usualStrike.
export function bestEver(shots, usual = new Map()) {
  return [...groupByClub(shots)].flatMap(([club, list]) => {
    const clean = list.filter((s) => s.carry != null && cleanStrike(s, usual.get(club)));
    return clean.length ? [clean.reduce((a, b) => (b.carry > a.carry ? b : a))] : [];
  });
}

// mode: "avg" uses every shot; "best" (Best 3) or "half" (Best 50%) uses bestShots,
// for metrics marked best.
export function progressSeries(sessions, club, metricId, mode = "avg", usual = new Map()) {
  const metric = PROGRESS_METRICS.find((m) => m.id === metricId);
  const useBest = mode !== "avg" && metric.best;
  const out = [];
  for (const ses of sessions) {
    const mine = club === "all" ? ses.shots : ses.shots.filter((s) => s.club === club);
    const shots = useBest ? bestShots(mine, usual, mode === "half" ? "half" : "3") : mine;
    const v = shots.length ? metric.fn(shots) : null;
    if (v == null) continue;
    const raw = (
      metric.get ? shots.map(metric.get).filter((x) => x != null) : values(shots, metric.id)
    ).map((x) => x * (metric.scale || 1));
    out.push({
      sessionId: ses.id,
      date: ses.date,
      value: v,
      n: shots.length,
      min: raw.length ? Math.min(...raw) : null,
      max: raw.length ? Math.max(...raw) : null,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// Frequency bins for a histogram. Step grows with the spread so there are about
// eight bars, never narrower than minStep.
export function histogram(xs, minStep) {
  if (!xs.length) return [];
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const raw = Math.max(minStep, (hi - lo) / 8);
  const step = [1, 2, 5, 10, 20, 25, 50].map((m) => m * minStep).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const count = Math.floor((hi - start) / step) + 1;
  const bins = Array.from({ length: count }, (_, i) => ({
    lo: start + i * step,
    hi: start + (i + 1) * step,
    n: 0,
  }));
  for (const x of xs) bins[Math.min(count - 1, Math.floor((x - start) / step))].n++;
  return bins.map((b) => ({ ...b, pct: b.n / xs.length }));
}

// Headline numbers for the shots on the fairway chart.
export function patternSummary(shots) {
  const clubs = new Set(shots.map((s) => s.club)).size;
  const offline = values(shots, "offline");
  return {
    shots: shots.length,
    clubs,
    carry: mean(values(shots, "carry")),
    total: mean(values(shots, "total")),
    aoa: mean(values(shots, "aoa")),
    smash: mean(values(shots, "smash")),
    spread: offline.length > 1 ? Math.max(...offline) - Math.min(...offline) : null,
    clubSpeed: mean(values(shots, "clubSpeed")),
    path: mean(values(shots, "path")),
  };
}

// Mishits: shots that miss by far more than the club usually does. A shot's miss
// is how far it finishes from a straight shot at the club's average carry (short
// and wide count; longer than average does not). A miss is a mishit when it sits
// beyond the usual outlier fence, the upper quartile plus 1.5 times the spread of
// the middle half, so a clean session can have none. Clubs with fewer than
// MISHIT_MIN_SHOTS shots keep every shot.
export const MISHIT_MIN_SHOTS = 5;

function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  return sorted[lo] + (sorted[Math.ceil(pos)] - sorted[lo]) * (pos - lo);
}

export function withoutMishits(shots) {
  const drop = new Set();
  for (const list of groupByClub(shots).values()) {
    const pts = list.filter((s) => s.carry != null && s.offline != null);
    if (pts.length < MISHIT_MIN_SHOTS) continue;
    const target = mean(pts.map((s) => s.carry));
    const miss = (s) => Math.hypot(s.offline, Math.max(0, target - s.carry));
    const sorted = pts.map(miss).sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const fence = q3 + 1.5 * (q3 - q1);
    for (const s of pts) if (miss(s) > fence) drop.add(s);
  }
  return shots.filter((s) => !drop.has(s));
}
