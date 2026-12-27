// HTML builders for the page's tables, lists and controls. Each takes plain data
// and returns markup; app.js decides when to call them.
import {
  clubFamily,
  clubName,
  compareClubs,
  FAMILIES,
  isPutt,
  shortName,
} from "./clubs.js?v=466bedd636";
import { esc, marker, niceTicks } from "./charts.js?v=466bedd636";
import { fmt, signed, lr, fmtLong, plural } from "./format.js?v=466bedd636";

export function playerButtons(names, current) {
  return names
    .map(
      (n) =>
        `<button type="button" class="seg" aria-pressed="${n === current}" data-player="${esc(n)}">${esc(n)}</button>`,
    )
    .join("");
}

export function rangeOptions(sessions, current) {
  const opts = [
    ["all", `All sessions (${sessions.length})`],
    ["last", "Latest session"],
    ...(sessions.length > 3 ? [["last3", "Last 3 sessions"]] : []),
    ...sessions
      .slice()
      .reverse()
      .map((s) => [`s:${s.id}`, fmtLong(s.date)]),
  ];
  return opts
    .map(
      ([v, l]) => `<option value="${esc(v)}"${v === current ? " selected" : ""}>${esc(l)}</option>`,
    )
    .join("");
}

export function figures(sum) {
  const show = (v, f) => (v == null ? "–" : f(v));
  const yds = (v) => `${fmt(v)} yds`;
  const deg = (v) => `${signed(v)}°`;
  return [
    [show(sum.carry, yds), "average carry"],
    [show(sum.total, yds), "average total"],
    [show(sum.path, deg), "average path"],
    [show(sum.aoa, deg), "average attack angle"],
    [show(sum.clubSpeed, (v) => `${fmt(v)} mph`), "average clubhead speed"],
    [
      show(sum.spread, yds),
      "left to right spread",
      "Yards between the farthest left and farthest right shots",
    ],
    [show(sum.smash, (v) => fmt(v, 2)), "average smash factor"],
    [sum.shots, sum.shots === 1 ? "shot" : "shots"],
  ]
    .map(([v, l, tip]) =>
      tip
        ? `<div class="dot" data-tip="${esc(tip)}"><b>${esc(v)}</b><span>${esc(l)}</span><span class="sr">${esc(tip)}</span></div>`
        : `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`,
    )
    .join("");
}

export function clubIcon(club, color, size = 16) {
  const shape = FAMILIES.find((f) => f.id === clubFamily(club)).shape;
  const c = size / 2;
  return `<svg width="${size}" height="${size}" aria-hidden="true">${marker(shape, c, c + 0.5, size * 0.78, `fill="${color}"`)}</svg>`;
}

// The fairway chart marks shots with club codes, so its legend shows the codes.
// items: [{ club, color }]
export function codeLegend(items) {
  return items
    .map(
      (i) =>
        `<li><b class="lcode" style="color:${i.color}" aria-hidden="true">${esc(shortName(i.club))}</b>${esc(clubName(i.club))}</li>`,
    )
    .join("");
}

// items: [{ club, color }]
export function legend(items) {
  return items
    .map((i) => `<li>${clubIcon(i.club, i.color, 18)}${esc(clubName(i.club))}</li>`)
    .join("");
}

const COLS = [
  [["Club"], (r) => `<span class="ch">${clubIcon(r.club, r.color)}${esc(clubName(r.club))}</span>`],
  [["Shots"], (r) => r.n],
  [["Carry", "yds"], (r) => fmt(r.carry)],
  [["Total", "yds"], (r) => fmt(r.total)],
  [["Clubhead", "mph"], (r) => fmt(r.clubSpeed)],
  [["Smash"], (r) => fmt(r.smash, 2)],
  [["Launch"], (r) => (r.launch == null ? "–" : `${fmt(r.launch, 1)}°`)],
  [["Attack"], (r) => (r.aoa == null ? "–" : `${signed(r.aoa)}°`)],
  [["Path"], (r) => (r.path == null ? "–" : `${signed(r.path)}°`)],
  [["Spin"], (r) => (r.backSpin == null ? "–" : Math.round(r.backSpin).toLocaleString("en-US"))],
  [["Height", "ft"], (r) => (r.peak == null ? "–" : fmt(r.peak))],
  [["Offline", "yds"], (r) => fmt(r.offline), "Average yards off the line, left or right"],
];

export function averagesTable(rows) {
  const head = COLS.map(
    ([[label, unit], , tip]) =>
      `<th scope="col"${tip ? ` class="dot" data-tip="${esc(tip)}"` : ""}>${esc(label)}${unit ? `<span class="unit">${esc(unit)}</span>` : ""}${tip ? `<span class="sr">${esc(tip)}</span>` : ""}</th>`,
  ).join("");
  const body = rows
    .map(
      (r) =>
        `<tr>${COLS.map(([, f], i) => (i ? `<td>${f(r)}</td>` : `<th scope="row">${f(r)}</th>`)).join("")}</tr>`,
    )
    .join("");
  return `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

// Best shot ever with each club: the usual columns for that one shot, plus its date.
const BEST_COLS = [
  COLS[0],
  [["Date"], (r) => esc(r.day)],
  ...COLS.slice(2, -1),
  [["Offline", "yds"], (r) => lr(r.offline), "Yards off the line, L for left and R for right"],
];

export function bestEverTable(shots) {
  const head = BEST_COLS.map(
    ([[label, unit], , tip]) =>
      `<th scope="col"${tip ? ` class="dot" data-tip="${esc(tip)}"` : ""}>${esc(label)}${unit ? `<span class="unit">${esc(unit)}</span>` : ""}${tip ? `<span class="sr">${esc(tip)}</span>` : ""}</th>`,
  ).join("");
  const body = shots
    .map(
      (r) =>
        `<tr>${BEST_COLS.map(([, f], i) => (i ? `<td>${f(r)}</td>` : `<th scope="row">${f(r)}</th>`)).join("")}</tr>`,
    )
    .join("");
  return `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

// One row per club on a shared yardage scale: a bar from shortest to longest
// distance and a dot at the average, so overlaps between clubs show at a glance.
// key is "carry" or "total".
export function distanceLadder(rows, key = "carry") {
  const lo = (r) => r[`${key}Min`];
  const hi = (r) => r[`${key}Max`];
  const unit = key === "clubSpeed" ? "mph" : "yds";
  const step = key === "clubSpeed" ? 10 : 25;
  rows = rows.filter((r) => Number.isFinite(lo(r)) && r[key] != null);
  if (!rows.length) return "";
  const max = Math.ceil(Math.max(...rows.map(hi)) / step) * step;
  const min = Math.max(0, Math.floor((Math.min(...rows.map(lo)) - 5) / step) * step);
  const pos = (v) => `${((v - min) / (max - min)) * 100}%`;
  const width = (v) => `${(v / (max - min)) * 100}%`;
  const ticks = niceTicks(min, max, 6)
    .map((t) => `<span style="left:${pos(t)}">${t}</span>`)
    .join("");
  const body = rows
    .map(
      (
        r,
      ) => `<div class="lrow" title="${esc(`${clubName(r.club)}: ${fmt(lo(r))} to ${fmt(hi(r))} ${unit}`)}">
        <span class="lname">${esc(clubName(r.club))}</span>
        <span class="ltrack"><i class="lrange" style="left:${pos(lo(r))};width:${width(hi(r) - lo(r))}"></i><i class="ldot" style="left:${pos(r[key])}"></i></span>
        <span class="lval">${fmt(r[key])}</span></div>`,
    )
    .join("");
  return `<div class="lrow laxis"><span></span><span class="ltrack">${ticks}</span><span class="lval">${unit}</span></div>${body}`;
}

// each: add "Each club", for charts that can draw one line per club.
export function clubOptions(clubs, current, each = false) {
  const opt = (v, label) =>
    `<option value="${v}"${current === v ? " selected" : ""}>${label}</option>`;
  const all = opt("all", "All clubs") + (each ? opt("each", "Each club") : "");
  return (
    all +
    clubs
      .map(
        (c) =>
          `<option value="${esc(c)}"${c === current ? " selected" : ""}>${esc(clubName(c))}</option>`,
      )
      .join("")
  );
}

export function sessionList(sessions, localIds) {
  return sessions
    .map((s) => {
      const out = new Set(s.excluded || []);
      const clubs = [...new Set(s.shots.filter((x) => !isPutt(x)).map((x) => x.club))]
        .sort(compareClubs)
        .map(clubName);
      const count = s.shots.filter((x, i) => !out.has(i) && !isPutt(x)).length;
      const rows = s.shots
        .map((x, i) =>
          isPutt(x)
            ? ""
            : `<tr class="${out.has(i) ? "out" : ""}">
          <td><input type="checkbox" aria-label="Count shot ${i + 1}" data-ses="${esc(s.id)}" data-i="${i}"${out.has(i) ? "" : " checked"}></td>
          <td>${esc(clubName(x.club))}</td><td>${fmt(x.carry)}</td><td>${fmt(x.total)}</td><td>${fmt(x.clubSpeed)}</td>
          <td>${fmt(x.smash, 2)}</td><td>${fmt(x.launch, 1)}</td><td>${signed(x.aoa)}</td><td>${signed(x.path)}</td>
          <td>${x.backSpin == null ? "–" : Math.round(x.backSpin).toLocaleString("en-US")}</td><td>${x.peak == null ? "–" : fmt(x.peak)}</td><td>${lr(x.offline)}</td></tr>`,
        )
        .join("");
      const unsaved = localIds.has(s.id) ? " · not saved" : "";
      return `<details class="ses"><summary><b>${esc(fmtLong(s.date))}</b>
        <span>${plural(count, "shot")} · ${esc(clubs.join(", "))}${unsaved}</span>
        ${s.thought ? `<span class="thought">“${esc(s.thought)}”</span>` : ""}
        <span class="showbtn"><span class="when-shut">Show shots</span><span class="when-open">Hide shots</span></span></summary>
        <div class="scroll shotscroll"><table class="shots"><thead><tr><th scope="col">Count</th><th scope="col">Club</th>
        <th scope="col">Carry</th><th scope="col">Total</th><th scope="col">Clubhead</th><th scope="col">Smash</th>
        <th scope="col">Launch</th><th scope="col">Attack</th><th scope="col">Path</th><th scope="col">Spin</th>
        <th scope="col">Height</th><th scope="col">Offline</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="sesfoot"><button type="button" class="btn quiet" data-del="${esc(s.id)}">Delete session</button></p></details>`;
    })
    .join("");
}
