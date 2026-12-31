// Page state, rendering and events.
import {
  bestEver,
  bestShots,
  usualStrike,
  clubTable,
  groupByClub,
  histogram,
  patternEllipse,
  progressSeries,
  patternSummary,
  withoutMishits,
  PROGRESS_METRICS,
} from "./stats.js?v=17b725e502";
import {
  usualClubSpeeds,
  withoutMissedClubRead,
  withoutWildClubSpeed,
} from "./parse.js?v=17b725e502";
import {
  clubColors,
  clubFamily,
  clubName,
  compareClubs,
  isPutt,
  shortName,
} from "./clubs.js?v=17b725e502";
import { dispersionSvg, progressSvg } from "./charts.js?v=17b725e502";
import { histogramSvg, trajectorySvg } from "./clubcharts.js?v=17b725e502";
import { flightPath } from "./flight.js?v=17b725e502";
import { fmt, fmtDay, fmtShort, fmtTime, lr } from "./format.js?v=17b725e502";
import * as views from "./views.js?v=17b725e502";
import * as store from "./store.js?v=17b725e502";
import { initUpload } from "./upload.js?v=17b725e502";
import { holeFor, holeSvg } from "./holes.js?v=17b725e502";
import { watchForNewVersion } from "./fresh.js?v=17b725e502";

const state = {
  sessions: [], // saved, shared
  local: [], // uploaded while saving is unavailable
  status: "loading",
  player: remembered("player"),
  range: "last",
  // Club picked in each section's dropdown, or "all".
  dropMishits: false,
  showTotal: false,
  // Best shots used by each section: "" for every shot, "3" for each session's best 3 per
  // club, "half" for each session's best 50% per club (see bestShots).
  bestPattern: "3", // shot pattern
  bestTable: "", // club averages
  bestLadder: "", // the by-club chart
  ladderKey: "carry", // measure shown in the by-club ladder: "carry", "total" or "clubSpeed"
  distKey: "carry", // measure shown in the shot distribution chart: "carry", "total" or "clubSpeed"
  colors: new Map(), // club code -> color for the clubs in range // leave out each club's worst shots everywhere
  pick: { pattern: "all", dist: "all", flight: "all", top: "all", progress: "all" },
  metric: "carry",
  stat: "best", // By session: "avg" of every shot, "best" (Best 3) or "half" (Best 50%)
  pending: [], // parsed files waiting for the upload dialog's Save
};

const $ = (id) => document.getElementById(id);

function remembered(key) {
  try {
    return localStorage.getItem(`rangelog.${key}`);
  } catch {
    return null;
  }
}
function remember(key, value) {
  try {
    localStorage.setItem(`rangelog.${key}`, value);
  } catch {
    /* storage unavailable: nothing to keep */
  }
}

// ---------- derived data ----------
const allSessions = () => [...state.sessions, ...state.local];

function players() {
  const names = new Map();
  for (const s of allSessions()) names.set(s.player, (names.get(s.player) || 0) + 1);
  for (const n of ["Joe", "Luke"]) if (!names.has(n)) names.set(n, 0);
  return [...names.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([n]) => n);
}

function playerSessions() {
  return allSessions()
    .filter((s) => s.player === state.player)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Shots that count: excluded ones dropped, each tagged with its session date.
function counted(session) {
  const out = new Set(session.excluded || []);
  return session.shots
    .filter((s, i) => !out.has(i) && !isPutt(s))
    .map((s) => ({ ...s, date: fmtShort(session.date) }));
}

function sessionsInRange() {
  const list = playerSessions();
  if (state.range === "last") return list.slice(-1);
  if (state.range === "last3") return list.slice(-3);
  if (state.range.startsWith("s:")) return list.filter((s) => s.id === state.range.slice(2));
  return list;
}

const tidy = (shots) => (state.dropMishits ? withoutMishits(shots) : shots);
// Each session's best shots, pooled; mishit exclusion has nothing to remove from these.
const usual = () => usualStrike(playerSessions().flatMap(counted));
const bestInRange = (how) => {
  const u = usual();
  return sessionsInRange().flatMap((s) => bestShots(counted(s), u, how));
};
const shotsInRange = () => tidy(sessionsInRange().flatMap(counted));

// ---------- rendering ----------
function render() {
  const names = players();
  if (!names.includes(state.player)) state.player = names[0];
  const list = playerSessions();
  if (state.range.startsWith("s:") && !list.some((s) => s.id === state.range.slice(2)))
    state.range = "last";
  $("players").innerHTML = views.playerButtons(names, state.player);
  $("range").innerHTML = views.rangeOptions(list, state.range);
  renderStatus();
  const has = list.length > 0;
  $("empty").hidden = has || state.status === "loading" || state.status === "slow";
  $("main").hidden = !has;
  if (!has) return;

  const shots = shotsInRange();
  const clubs = clubTable(shots).map((r) => r.club);
  state.colors = clubColors(clubs);
  const rows = clubTable(state.bestTable ? bestInRange(state.bestTable) : shots);
  for (const r of rows) r.color = state.colors.get(r.club);
  for (const [key, id] of PICKERS) {
    const each = key === "progress"; // By session can also draw a line per club
    const ok = ["all", ...(each ? ["each"] : []), ...clubs];
    if (!ok.includes(state.pick[key])) state.pick[key] = "all";
    $(id).innerHTML = views.clubOptions(clubs, state.pick[key], each);
  }
  drawPattern();
  $("tbl").innerHTML = views.averagesTable(rows);
  // Best shot ever: every session he has logged, whatever range is picked above.
  const everShots = list.flatMap((ses) =>
    counted(ses).map((shot) => ({ ...shot, day: fmtDay(ses.date) })),
  );
  const best = bestEver(everShots, usual());
  const bestColors = clubColors(best.map((r) => r.club));
  for (const r of best) r.color = bestColors.get(r.club);
  $("besttbl").innerHTML = views.bestEverTable(best);
  const ladderRows = clubTable(state.bestLadder ? bestInRange(state.bestLadder) : shots);
  $("ladder").innerHTML = ladderRows.length
    ? views.distanceLadder(ladderRows, state.ladderKey)
    : "";
  $("metric").innerHTML = PROGRESS_METRICS.map(
    (m) => `<option value="${m.id}"${m.id === state.metric ? " selected" : ""}>${m.label}</option>`,
  ).join("");
  drawDistribution();
  drawFlight();
  drawProgress();
  $("sessions").innerHTML = views.sessionList(
    list.slice().reverse(),
    new Set(state.local.map((s) => s.id)),
  );
}

function renderStatus() {
  const msg = {
    loading: "Loading…",
    slow: "Still loading…",
    offline: "Not connected to the database yet.",
    error: "Couldn't load saved sessions. Reload the page.",
    ready: "",
  }[state.status];
  $("status").textContent = msg;
  $("status").hidden = !msg;
}

const PICKERS = [
  ["pattern", "pclub"],
  ["dist", "dclub"],
  ["flight", "fclub"],
  ["top", "tclub"],
  ["progress", "sclub"],
];

// Shots in range for one section's club pick.
function picked(key, best = "") {
  const club = state.pick[key];
  const shots = best ? bestInRange(best) : shotsInRange();
  return club === "all" ? shots : shots.filter((s) => s.club === club);
}

function drawPattern() {
  const fig = $("pattern");
  const key = state.showTotal ? "total" : "carry";
  const shots = picked("pattern", state.bestPattern);
  $("figs").innerHTML = views.figures(patternSummary(shots));
  const clubs = [...groupByClub(shots)].map(([club, shots]) => ({
    club,
    name: clubName(club),
    short: shortName(club),
    family: clubFamily(club),
    color: state.colors.get(club),
    shots: shots.filter((s) => s.offline != null && s[key] != null),
    // Three best shots can sit in a line and stretch an oval across the page; skip it.
    ellipse: state.bestPattern && shots.length <= 3 ? null : patternEllipse(shots, key),
  }));
  $("legend").innerHTML = clubs.length > 1 ? views.codeLegend(clubs) : "";
  const hole = holeFor(state.player, state.pick.pattern);
  const W = fig.clientWidth;
  const H = fig.clientHeight;
  fig.innerHTML = !clubs.length
    ? ""
    : hole
      ? holeSvg({ W, H, hole, clubs, key })
      : dispersionSvg({ W, H, clubs, key });
}

const size = (el) => ({ W: el.clientWidth, H: el.clientHeight });

const DIST_LABELS = {
  carry: "Carry (yds)",
  total: "Total (yds)",
  clubSpeed: "Clubhead speed (mph)",
};

function drawDistribution() {
  const key = state.distKey;
  const values = picked("dist")
    .map((s) => s[key])
    .filter((v) => v != null);
  $("distunit").textContent = DIST_LABELS[key];
  $("hdist").innerHTML = histogramSvg({
    ...size($("hdist")),
    bins: histogram(values, 1),
    unit: key === "clubSpeed" ? "mph" : "yds",
  });
}

function drawProgress() {
  const metric = PROGRESS_METRICS.find((m) => m.id === state.metric);
  const sessions = playerSessions().map((s) => ({ ...s, shots: tidy(counted(s)) }));
  $("statwrap").hidden = !metric.best;
  const seriesFor = (club) => progressSeries(sessions, club, metric.id, state.stat, usual());
  let lines;
  if (state.pick.progress === "each") {
    // One line per club across all his sessions, each in its own color.
    const clubs = [...new Set(sessions.flatMap((s) => s.shots.map((x) => x.club)))].sort(
      compareClubs,
    );
    const colors = clubColors(clubs);
    lines = clubs
      .map((club) => ({
        club,
        name: clubName(club),
        tag: shortName(club),
        color: colors.get(club),
        points: seriesFor(club),
      }))
      .filter((l) => l.points.length);
  } else {
    lines = [{ color: "var(--orange)", points: seriesFor(state.pick.progress), ranges: true }];
  }
  const any = lines.some((l) => l.points.length);
  $("progress").innerHTML = any
    ? progressSvg({
        ...size($("progress")),
        lines,
        digits: metric.digits,
        fmtDate: fmtShort,
        fmtTime,
      })
    : "";
  $("plegend").innerHTML = lines.length > 1 ? views.legend(lines) : "";
}

function drawFlight() {
  const shots = picked("flight");
  const paths = shots.map((s) => ({
    ...flightPath(s),
    club: s.club,
    color: state.colors.get(s.club),
    tip: `${clubName(s.club)}: ${fmt(s.carry)} yds carry, ${s.peak == null ? "" : `${fmt(s.peak)} ft high, `}${lr(s.offline)}, ${s.date}`,
  }));
  $("tside").innerHTML = trajectorySvg({ ...size($("tside")), paths, view: "side" });
  const top = state.pick.top;
  const topPaths = top === "all" ? paths : paths.filter((p) => p.club === top);
  $("ttop").innerHTML = trajectorySvg({ ...size($("ttop")), paths: topPaths, view: "top" });
  const clubs = [...new Set(shots.map((s) => s.club))]
    .sort(compareClubs)
    .map((club) => ({ club, color: state.colors.get(club) }));
  $("flegend").innerHTML = clubs.length > 1 ? views.legend(clubs) : "";
}

// ---------- events ----------
function bind() {
  watchForNewVersion();
  const startUpload = initUpload({ state, players, allSessions, render, remember });
  $("players").addEventListener("click", (e) => {
    const b = e.target.closest("[data-player]");
    if (!b) return;
    state.player = b.dataset.player;
    state.range = "last";
    state.pick = { pattern: "all", dist: "all", flight: "all", top: "all", progress: "all" };
    remember("player", state.player);
    render();
  });
  $("distkey").addEventListener("change", (e) => {
    state.distKey = e.target.value;
    drawDistribution();
  });
  $("ladderkey").addEventListener("change", (e) => {
    state.ladderKey = e.target.value;
    render();
  });
  $("total").addEventListener("change", (e) => {
    state.showTotal = e.target.checked;
    drawPattern();
  });
  // Each section has a Best 3 and a Best 50% box; checking one clears the other.
  const bestBoxes = [
    ["bestPattern", "bestpattern", "bestpatternhalf", () => drawPattern()],
    ["bestLadder", "bestladder", "bestladderhalf", render],
    ["bestTable", "besttable", "besttablehalf", render],
  ];
  for (const [key, three, half, redraw] of bestBoxes) {
    const sync = (how) => {
      state[key] = how;
      $(three).checked = how === "3";
      $(half).checked = how === "half";
      redraw();
    };
    $(three).addEventListener("change", (e) => sync(e.target.checked ? "3" : ""));
    $(half).addEventListener("change", (e) => sync(e.target.checked ? "half" : ""));
  }
  $("mishits").addEventListener("change", (e) => {
    state.dropMishits = e.target.checked;
    render();
  });
  $("range").addEventListener("change", (e) => {
    state.range = e.target.value;
    render();
  });
  const redrawFor = {
    pattern: () => drawPattern(),
    dist: () => drawDistribution(),
    progress: () => drawProgress(),
    flight: () => drawFlight(),
    top: () => drawFlight(),
  };
  for (const [key, id] of PICKERS) {
    $(id).addEventListener("change", (e) => {
      state.pick[key] = e.target.value;
      redrawFor[key]();
    });
  }
  $("stat").addEventListener("change", (e) => {
    state.stat = e.target.value;
    drawProgress();
  });
  $("metric").addEventListener("change", (e) => {
    state.metric = e.target.value;
    drawProgress();
  });

  $("sessions").addEventListener("change", async (e) => {
    const box = e.target.closest("input[data-ses]");
    if (!box) return;
    const ses = allSessions().find((s) => s.id === box.dataset.ses);
    const out = new Set(ses.excluded || []);
    const i = +box.dataset.i;
    box.checked ? out.delete(i) : out.add(i);
    const excluded = [...out].sort((a, b) => a - b);
    box.closest("tr").classList.toggle("out", !box.checked);
    if (state.local.includes(ses) || !store.canSave()) {
      ses.excluded = excluded;
      render();
      return;
    }
    try {
      await store.setExcluded(ses.id, excluded);
    } catch {
      box.checked = !box.checked;
      box.closest("tr").classList.toggle("out", !box.checked);
    }
  });
  $("sessions").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del]");
    if (!b) return;
    e.preventDefault(); // the button sits in the row header; keep it from opening the shot list
    if (b.dataset.armed !== "1") {
      b.dataset.armed = "1";
      b.textContent = "Click again to delete";
      b.classList.add("danger");
      return;
    }
    const local = state.local.findIndex((s) => s.id === b.dataset.del);
    if (local >= 0) {
      state.local.splice(local, 1);
      render();
      return;
    }
    try {
      await store.deleteSession(b.dataset.del);
    } catch {
      b.textContent = "Couldn't delete";
    }
  });

  const pick = () => startUpload();
  $("add").addEventListener("click", pick);
  $("add2").addEventListener("click", pick);
  let depth = 0;
  document.addEventListener("dragenter", (e) => {
    if (![...e.dataTransfer.types].includes("Files")) return;
    depth++;
    document.body.classList.add("dragging");
  });
  document.addEventListener("dragleave", () => {
    depth = Math.max(0, depth - 1);
    if (!depth) document.body.classList.remove("dragging");
  });
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    depth = 0;
    document.body.classList.remove("dragging");
    const files = [...e.dataTransfer.files].filter((f) => /\.csv$/i.test(f.name));
    if (files.length) startUpload(files);
  });

  // Shot details on hover, and on tap for touch screens.
  const tip = $("tip");
  const show = (e) => {
    const d = e.target.closest?.(".dot");
    if (!d) {
      tip.hidden = true;
      return;
    }
    tip.textContent = d.dataset.tip;
    tip.hidden = false;
    place(e);
  };
  const place = (e) => {
    if (tip.hidden) return;
    const x = Math.max(8, Math.min(e.clientX + 16, window.innerWidth - tip.offsetWidth - 8));
    const y = Math.max(8, e.clientY - tip.offsetHeight - 14);
    tip.style.transform = `translate(${x}px, ${y}px)`;
  };
  document.addEventListener("pointerover", show);
  document.addEventListener("pointerdown", show);
  document.addEventListener("pointermove", place);

  const redraw = new ResizeObserver(() => {
    if (!playerSessions().length) return;
    drawPattern();
    drawDistribution();
    drawFlight();
    drawProgress();
  });
  for (const id of ["pattern", "hdist", "tside", "progress"]) redraw.observe($(id));
}

bind();
render();
store.connect({
  onSessions: (list) => {
    const good = list
      .filter((s) => s && s.player && s.date && Array.isArray(s.shots))
      .map((s) => ({ ...s, shots: s.shots.map(withoutMissedClubRead) }));
    // Each golfer's own usual speeds decide which readings are wild.
    const usual = new Map();
    for (const p of new Set(good.map((s) => s.player)))
      usual.set(p, usualClubSpeeds(good.filter((s) => s.player === p).flatMap((s) => s.shots)));
    state.sessions = good.map((s) => ({
      ...s,
      shots: s.shots.map((x) => withoutWildClubSpeed(x, usual.get(s.player))),
    }));
    render();
  },
  onStatus: (s) => {
    if (state.status === "ready" && s === "slow") return;
    state.status = s;
    render();
  },
});
