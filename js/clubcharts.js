// SVG builders for the one-club section: frequency histograms and ball-flight paths.
import { esc, niceTicks } from "./charts.js?v=91b9a719b0";

// bins: [{ lo, hi, n, pct }] from stats.histogram
export function histogramSvg({ W, H, bins, unit }) {
  if (!bins.length) return "";
  const padL = 52;
  const padR = 12;
  const padT = 34;
  const padB = 40;
  const lo = bins[0].lo;
  const hi = bins.at(-1).hi;
  const top = Math.max(...bins.map((b) => b.pct));
  const sx = (v) => padL + ((v - lo) / (hi - lo)) * (W - padL - padR);
  const sy = (p) => padT + (1 - p / top) * (H - padT - padB);
  const parts = [];
  for (const t of niceTicks(0, top * 100, 4)) {
    parts.push(
      `<line x1="${padL}" x2="${W - padR}" y1="${sy(t / 100)}" y2="${sy(t / 100)}" stroke="var(--grid)"/>`,
      `<text x="${padL - 10}" y="${sy(t / 100) + 6}" text-anchor="end" class="tick">${t}%</text>`,
    );
  }
  const barW = Math.max(4, sx(bins[0].hi) - sx(bins[0].lo) - 4);
  const labelEvery = Math.max(1, Math.ceil(bins.length / Math.floor((W - padL) / 56)));
  bins.forEach((b, i) => {
    const x = sx(b.lo) + 2;
    if (b.n) {
      const y = sy(b.pct);
      const tip = `${b.lo}–${b.hi} ${unit}: ${b.n} ${b.n === 1 ? "shot" : "shots"}`;
      parts.push(
        `<rect x="${x}" y="${y}" width="${barW}" height="${H - padB - y}" rx="3" fill="var(--blue)" class="dot" data-tip="${esc(tip)}"/>`,
        `<text x="${x + barW / 2}" y="${y - 8}" text-anchor="middle" class="val">${Math.round(b.pct * 100)}%</text>`,
      );
    }
    if (i % labelEvery === 0) {
      parts.push(
        `<text x="${sx(b.lo)}" y="${H - 12}" text-anchor="middle" class="tick">${b.lo}</text>`,
      );
    }
  });
  parts.push(
    `<line x1="${padL}" x2="${W - padR}" y1="${H - padB}" y2="${H - padB}" stroke="var(--ink2)"/>`,
  );
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Share of shots by ${esc(unit)}">${parts.join("")}</svg>`;
}

// paths: [{ side: [{x,y}], top: [{x,z}], color, tip }]
export function trajectorySvg({ W, H, paths, view }) {
  if (!paths.length) return "";
  const padL = 56;
  const padR = 14;
  const padT = 14;
  const padB = 38;
  const maxX = Math.ceil(Math.max(...paths.map((p) => p.side.at(-1).x)) / 20) * 20 + 10;
  const side = view === "side";
  const vals = paths.flatMap((p) => (side ? p.side.map((q) => q.y) : p.top.map((q) => q.z)));
  const yHi = side
    ? Math.max(30, Math.ceil(Math.max(...vals) / 20) * 20)
    : Math.max(10, Math.ceil(Math.max(...vals.map(Math.abs)) / 5) * 5);
  const yLo = side ? 0 : -yHi;
  const sx = (v) => padL + (v / maxX) * (W - padL - padR);
  const sy = (v) => padT + (1 - (v - yLo) / (yHi - yLo)) * (H - padT - padB);
  const parts = [];
  for (const t of niceTicks(yLo, yHi, 4)) {
    // From above, the golfer faces right across the page, so his left is up.
    const label = side ? `${t} ft` : t === 0 ? "0" : `${Math.abs(t)} ${t > 0 ? "L" : "R"}`;
    parts.push(
      `<line x1="${padL}" x2="${W - padR}" y1="${sy(t)}" y2="${sy(t)}" stroke="var(--grid)"/>`,
      `<text x="${padL - 10}" y="${sy(t) + 6}" text-anchor="end" class="tick">${label}</text>`,
    );
  }
  for (const t of niceTicks(0, maxX, W < 520 ? 4 : 8)) {
    parts.push(`<text x="${sx(t)}" y="${H - 10}" text-anchor="middle" class="tick">${t}</text>`);
  }
  const base = side ? sy(0) : H - padB;
  parts.push(
    `<line x1="${padL}" x2="${W - padR}" y1="${base}" y2="${base}" stroke="var(--ink2)"/>`,
  );
  if (!side) {
    parts.push(
      `<line x1="${padL}" x2="${W - padR}" y1="${sy(0)}" y2="${sy(0)}" stroke="var(--ink2)" stroke-dasharray="6 5"/>`,
    );
  }
  for (const p of paths) {
    const pts = side ? p.side.map((q) => [q.x, q.y]) : p.top.map((q) => [q.x, -q.z]);
    const d = pts
      .map(([x, y], i) => `${i ? "L" : "M"}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`)
      .join("");
    parts.push(
      `<path d="${d}" fill="none" stroke="${p.color || "var(--orange)"}" stroke-width="2.5" stroke-linecap="round" opacity=".85"/>`,
      `<path d="${d}" fill="none" stroke="transparent" stroke-width="14" class="dot" data-tip="${esc(p.tip)}"/>`,
    );
  }
  const label = side ? "Ball flight from the side" : "Ball flight from above";
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}">${parts.join("")}</svg>`;
}
