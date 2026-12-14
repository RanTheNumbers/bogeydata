// SVG markup builders. Each takes sizes and data and returns a string;
// the app puts it in the page and reads data-tip for hover text.
import { ellipsePoints } from "./stats.js?v=a75b01daf4";

export function esc(v) {
  return String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function niceTicks(lo, hi, count = 5) {
  const span = hi - lo || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step)
    out.push(+v.toFixed(6));
  return out;
}

export function marker(shape, x, y, size, attrs) {
  const r = size / 2;
  if (shape === "square") {
    return `<rect x="${x - r * 0.9}" y="${y - r * 0.9}" width="${r * 1.8}" height="${r * 1.8}" rx="1.5" ${attrs}/>`;
  }
  if (shape === "triangle") {
    const h = r * 1.15;
    return `<path d="M${x} ${y - h}L${x + h} ${y + h * 0.8}L${x - h} ${y + h * 0.8}Z" ${attrs}/>`;
  }
  return `<circle cx="${x}" cy="${y}" r="${r}" ${attrs}/>`;
}

export const leftRight = (v) =>
  Math.abs(v) < 0.5 ? "on line" : `${Math.abs(v).toFixed(0)} ${v < 0 ? "L" : "R"}`;

// clubs: [{ club, name, short, family, color, shots: [{ offline, carry, total, date }], ellipse }]
// key picks the distance up the page: "carry" or "total".
export function dispersionSvg({ W, H, clubs, key = "carry" }) {
  const all = clubs.flatMap((c) => c.shots);
  if (!all.length) return "";
  const narrow = W < 420;
  const padL = narrow ? 38 : 48;
  const padB = 32;
  const padT = 16;
  // Width follows the shots, not the ovals, so one stretched oval can't squash the view.
  const maxAbs = Math.max(...all.map((s) => Math.abs(s.offline)));
  const X = Math.max(30, Math.ceil((maxAbs + 8) / 10) * 10);
  // Height covers the shots and every oval whole, with room above for the club labels.
  const ovalYs = clubs.flatMap((c) =>
    c.ellipse ? ellipsePoints(c.ellipse, 48).map((p) => p.y) : [],
  );
  const lows = [...all.map((s) => s[key] - 20), ...ovalYs.map((y) => y - 5)];
  const highs = [...all.map((s) => s[key] + 20), ...ovalYs.map((y) => y + 15)];
  const yMin = Math.max(0, Math.floor(Math.min(...lows) / 10) * 10);
  const yMax = Math.ceil(Math.max(...highs) / 10) * 10;
  const sx = (x) => padL + ((x + X) / (2 * X)) * (W - padL - 6);
  const sy = (y) => padT + (1 - (y - yMin) / (yMax - yMin)) * (H - padT - padB);
  const parts = [
    `<defs><clipPath id="plot"><rect x="${padL}" y="${padT}" width="${W - padL - 6}" height="${H - padT - padB}"/></clipPath></defs>`,
  ];

  // Fairway: mowing stripes every 10 yds, rough beyond 25 yds either side.
  parts.push(
    `<rect x="${padL}" y="${padT}" width="${W - padL - 6}" height="${H - padT - padB}" fill="var(--fair)"/>`,
  );
  for (let y = yMin; y < yMax; y += 10) {
    if ((y / 10) % 2)
      parts.push(
        `<rect x="${padL}" y="${sy(y + 10)}" width="${W - padL - 6}" height="${sy(y) - sy(y + 10)}" fill="var(--fair2)"/>`,
      );
  }
  if (X > 25) {
    parts.push(
      `<rect x="${padL}" y="${padT}" width="${sx(-25) - padL}" height="${H - padT - padB}" fill="var(--rough)"/>`,
    );
    parts.push(
      `<rect x="${sx(25)}" y="${padT}" width="${W - 6 - sx(25)}" height="${H - padT - padB}" fill="var(--rough)"/>`,
    );
  }
  parts.push(
    `<line x1="${sx(0)}" x2="${sx(0)}" y1="${padT}" y2="${H - padB}" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="6 5"/>`,
  );

  // Axes: carry or total yards up the left, yards offline along the bottom.
  for (const t of niceTicks(yMin, yMax, narrow ? 5 : 8)) {
    parts.push(
      `<line x1="${padL}" x2="${W - 6}" y1="${sy(t)}" y2="${sy(t)}" stroke="var(--line)" stroke-opacity=".35"/>`,
    );
    parts.push(`<text x="${padL - 6}" y="${sy(t) + 4}" text-anchor="end" class="tick">${t}</text>`);
  }
  // Yards off the target line: plain numbers, with "Left" and "Right" at the edges.
  for (const t of niceTicks(-X, X, narrow ? 4 : 6)) {
    // Skip numbers that would run into the "Left" and "Right" labels.
    if (Math.abs(t) >= X || sx(t) - padL < 56 || W - sx(t) < 60) continue;
    parts.push(
      `<text x="${sx(t)}" y="${H - 9}" text-anchor="middle" class="tick">${Math.abs(t)}</text>`,
    );
  }
  parts.push(
    `<text x="${padL + 4}" y="${H - 9}" class="tick side">Left</text>`,
    `<text x="${W - 10}" y="${H - 9}" text-anchor="end" class="tick side">Right</text>`,
  );

  for (const c of clubs) {
    if (!c.ellipse) continue;
    const d =
      ellipsePoints(c.ellipse)
        .map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
        .join("") + "Z";
    parts.push(
      `<path d="${d}" fill="${c.color}" fill-opacity=".14" stroke="${c.color}" stroke-width="1.5" clip-path="url(#plot)"/>`,
    );
  }
  // Each shot is marked with its club ("7", "PW", "D") in the club's color, so no
  // separate club labels are needed.
  for (const c of clubs) {
    for (const s of c.shots) {
      const tip = `${c.name}: ${s[key].toFixed(0)} yds ${key}, ${leftRight(s.offline)}${s.date ? `, ${s.date}` : ""}`;
      parts.push(
        `<text x="${sx(s.offline).toFixed(1)}" y="${(sy(s[key]) + 6).toFixed(1)}" text-anchor="middle" class="dot shotmark${c.short.length > 1 ? " wide" : ""}" fill="${c.color}" data-tip="${esc(tip)}">${esc(c.short)}</text>`,
      );
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Shot pattern by club: ${key} distance against yards left or right of the target line">${parts.join("")}</svg>`;
}

// lines: [{ name?, color, ranges?, points: [{ date: "YYYY-MM-DDTHH:MM", value, min, max, n }] }]
// Sessions sit evenly spaced in date order, so two on one day never collide.
// A day with more than one session shows each session's time under its date.
// ranges draws each session's low-to-high bar; it is left off when several lines share the chart.
// A line with a tag ("7", "PW") is labeled at its last point.
export function progressSvg({ W, H, lines, digits, fmtDate, fmtTime }) {
  const dates = [...new Set(lines.flatMap((l) => l.points.map((p) => p.date)))].sort();
  if (!dates.length) return "";
  const narrow = W < 520;
  const padL = 56;
  const padR = lines.some((l) => l.tag) ? 44 : 18;
  const padT = 18;
  const days = dates.map(fmtDate);
  const shared = days.some((d, i) => days.indexOf(d) !== i);
  const padB = shared ? 52 : 34;
  const gap = (W - padL - padR) / dates.length;
  const xOf = (date) => padL + gap * (dates.indexOf(date) + 0.5);
  const all = lines.flatMap((l) => l.points.map((p) => ({ ...p, ranges: l.ranges })));
  let lo = Math.min(...all.map((p) => (p.ranges ? (p.min ?? p.value) : p.value)));
  let hi = Math.max(...all.map((p) => (p.ranges ? (p.max ?? p.value) : p.value)));
  const span = hi - lo || Math.abs(hi) * 0.1 || 1;
  lo -= span * 0.15;
  hi += span * 0.15;
  const sy = (v) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const parts = [];
  for (const t of niceTicks(lo, hi, 5)) {
    parts.push(
      `<line x1="${padL}" x2="${W - padR}" y1="${sy(t)}" y2="${sy(t)}" stroke="var(--grid)"/>`,
    );
    parts.push(
      `<text x="${padL - 8}" y="${sy(t) + 4}" text-anchor="end" class="tick">${esc(t)}</text>`,
    );
  }
  if (lo < 0 && hi > 0)
    parts.push(
      `<line x1="${padL}" x2="${W - padR}" y1="${sy(0)}" y2="${sy(0)}" stroke="var(--ink2)"/>`,
    );
  const step = Math.max(1, Math.ceil(dates.length / (narrow ? 4 : 8)));
  dates.forEach((date, i) => {
    if (i % step && i !== dates.length - 1) return;
    const twin = days.filter((d) => d === days[i]).length > 1;
    const y = H - (shared ? 26 : 8);
    parts.push(
      `<text x="${xOf(date)}" y="${y}" text-anchor="middle" class="tick">${esc(days[i])}</text>`,
    );
    if (twin)
      parts.push(
        `<text x="${xOf(date)}" y="${y + 20}" text-anchor="middle" class="tick">${esc(fmtTime(date))}</text>`,
      );
  });
  for (const l of lines) {
    if (l.ranges)
      for (const p of l.points)
        if (p.min != null)
          parts.push(
            `<line x1="${xOf(p.date)}" x2="${xOf(p.date)}" y1="${sy(p.min)}" y2="${sy(p.max)}" stroke="${l.color}" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>`,
          );
    if (l.points.length > 1) {
      const d = l.points
        .map((p, i) => `${i ? "L" : "M"}${xOf(p.date).toFixed(1)} ${sy(p.value).toFixed(1)}`)
        .join("");
      parts.push(
        `<path d="${d}" fill="none" stroke="${l.color}" stroke-width="2.5" stroke-linejoin="round"/>`,
      );
    }
  }
  const tags = lines
    .filter((l) => l.tag && l.points.length)
    .map((l) => {
      const p = l.points.at(-1);
      return { l, x: xOf(p.date) + 12, y: sy(p.value) + 5 };
    })
    .sort((a, b) => a.x - b.x || a.y - b.y);
  // Tags that end on the same session stack downward so none overlap.
  for (let i = 1; i < tags.length; i++)
    if (tags[i].x === tags[i - 1].x && tags[i].y - tags[i - 1].y < 15)
      tags[i].y = tags[i - 1].y + 15;
  for (const t of tags)
    parts.push(
      `<text x="${t.x}" y="${t.y}" class="shotmark wide" fill="${t.l.color}" stroke="var(--bg)">${esc(t.l.tag)}</text>`,
    );
  for (const l of lines)
    for (const p of l.points) {
      const range =
        l.ranges && p.min != null
          ? `, range ${p.min.toFixed(digits)}–${p.max.toFixed(digits)}`
          : "";
      const who = l.name ? `${l.name}, ` : "";
      const tip = `${who}${fmtDate(p.date)}, ${fmtTime(p.date)}: ${p.value.toFixed(digits)} (${p.n} ${p.n === 1 ? "shot" : "shots"}${range})`;
      parts.push(
        `<circle cx="${xOf(p.date)}" cy="${sy(p.value)}" r="7" class="dot" fill="${l.color}" stroke="var(--bg)" stroke-width="2" data-tip="${esc(tip)}"/>`,
      );
    }
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Session averages over time">${parts.join("")}</svg>`;
}
