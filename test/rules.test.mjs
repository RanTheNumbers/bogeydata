import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseGsproCsv,
  dateFromFilename,
  faceMeasured,
  withoutMissedClubRead,
} from "../js/parse.js";
import { bestEver, clubTable, patternEllipse, progressSeries, sd } from "../js/stats.js";
import { clubName, clubFamily, compareClubs } from "../js/clubs.js";

const csv = readFileSync(
  new URL("./fixtures/gspro-export12-09-26-18-35-46.csv", import.meta.url),
  "utf8",
);

test("parses the GSPro export and drops the repeated last row", () => {
  const { shots, duplicatesRemoved } = parseGsproCsv(csv);
  assert.equal(shots.length, 27);
  assert.equal(duplicatesRemoved, 1);
  assert.equal(shots[0].club, "LW");
  assert.equal(shots[0].carry, 59.588);
  assert.equal(faceMeasured(shots), false);
});

test("rejects files without Club or Carry", () => {
  assert.throws(() => parseGsproCsv("a,b\n1,2"), /GSPro/);
});

test("reads the session time from GSPro's file name", () => {
  assert.equal(dateFromFilename("gspro-export12-09-26-18-35-46.csv"), "2026-12-09T18:35");
  assert.equal(dateFromFilename("shots.csv"), null);
});

test("club names, families and bag order", () => {
  assert.equal(clubName("I7"), "7 Iron");
  assert.equal(clubName("H3"), "3 Hybrid");
  assert.equal(clubName("GW"), "Gap Wedge");
  assert.equal(clubFamily("H3"), "wood");
  assert.equal(clubFamily("PW"), "wedge");
  assert.deepEqual(["LW", "I7", "DR", "H3", "PW"].sort(compareClubs), [
    "DR",
    "H3",
    "I7",
    "PW",
    "LW",
  ]);
});

test("club table averages match hand math", () => {
  const { shots } = parseGsproCsv(csv);
  const i7 = clubTable(shots).find((r) => r.club === "I7");
  assert.equal(i7.n, 3);
  assert.ok(Math.abs(i7.carry - (107.0872 + 123.5953 + 118.9405) / 3) < 0.01);
});

test("pattern ellipse: axis-aligned spread gives sd-based radii", () => {
  const pts = [
    { offline: -1, carry: 100 },
    { offline: 1, carry: 100 },
    { offline: 0, carry: 90 },
    { offline: 0, carry: 110 },
  ];
  const e = patternEllipse(pts);
  assert.ok(Math.abs(e.cx) < 1e-9 && Math.abs(e.cy - 100) < 1e-9);
  assert.ok(Math.abs(e.a - 2 * sd([100, 100, 90, 110])) < 1e-6);
  assert.equal(patternEllipse(pts.slice(0, 2)), null);
});

test("progress series is one point per session, in date order", () => {
  const s = (id, date, carries) => ({
    id,
    date,
    shots: carries.map((c) => ({ club: "I7", carry: c })),
  });
  const out = progressSeries(
    [s("b", "2026-12-20T10:00", [120]), s("a", "2026-12-09T18:35", [110, 130])],
    "I7",
    "carry",
  );
  assert.deepEqual(
    out.map((p) => [p.sessionId, p.value, p.min, p.max]),
    [
      ["a", 120, 110, 130],
      ["b", 120, 120, 120],
    ],
  );
});

test("flight path lands at the carry and peaks at the measured height", async () => {
  const { flightPath } = await import("../js/flight.js");
  const { shots } = parseGsproCsv(csv);
  for (const s of shots.slice(0, 18)) {
    const { side, top } = flightPath(s);
    assert.ok(Math.abs(side.at(-1).x - s.carry) < 0.01);
    assert.ok(Math.abs(Math.max(...side.map((p) => p.y)) - s.peak) < s.peak * 0.08);
    assert.ok(Math.abs(top.at(-1).z - s.offline) < 0.01);
  }
});

test("histogram bins cover every value and sum to 100%", async () => {
  const { histogram } = await import("../js/stats.js");
  const bins = histogram([100.2, 103.9, 117.5, 120], 1);
  assert.equal(
    bins.reduce((a, b) => a + b.n, 0),
    4,
  );
  assert.ok(Math.abs(bins.reduce((a, b) => a + b.pct, 0) - 1) < 1e-9);
  assert.ok(bins[0].lo <= 100.2 && bins.at(-1).hi > 120);
});

test("putts never enter the data", () => {
  const head = "Carry,TotalDistance,BallSpeed,Club,ClubSpeed,Offline";
  const { shots } = parseGsproCsv(`${head}\n1185.9,2.9,5,PT,4,0\n120,135,95,I7,68,1`);
  assert.deepEqual(
    shots.map((s) => s.club),
    ["I7"],
  );
});

test("mishits: clear outliers per club are dropped; small clubs untouched", async () => {
  const { withoutMishits } = await import("../js/stats.js");
  const i7 = Array.from({ length: 10 }, (_, i) => ({
    club: "I7",
    carry: 120 + (i % 3),
    offline: i % 2,
  }));
  i7[4] = { club: "I7", carry: 121, offline: -30 }; // big miss left
  const pw = [100, 101, 60].map((c) => ({ club: "PW", carry: c, offline: 0 }));
  const kept = withoutMishits([...i7, ...pw]);
  assert.equal(kept.length, 12);
  assert.ok(!kept.includes(i7[4]));
  assert.equal(kept.filter((s) => s.club === "PW").length, 3);
});

test("mishits count short and wide misses, never long ones", async () => {
  const { withoutMishits } = await import("../js/stats.js");
  const base = Array.from({ length: 8 }, () => ({ club: "DR", carry: 150, offline: 0 }));
  const long = { club: "DR", carry: 200, offline: 0 };
  const short = { club: "DR", carry: 120, offline: 0 };
  const kept = withoutMishits([...base, long, short]);
  assert.ok(kept.includes(long));
  assert.ok(!kept.includes(short));
});

test("a tidy session has no mishits", async () => {
  const { withoutMishits } = await import("../js/stats.js");
  const shots = Array.from({ length: 12 }, (_, i) => ({
    club: "I7",
    carry: 118 + (i % 5),
    offline: (i % 4) - 2,
  }));
  assert.equal(withoutMishits(shots).length, 12);
});

test("blanks club numbers when the monitor missed the club", () => {
  const miss = withoutMissedClubRead({
    carry: 129,
    offline: -32,
    clubSpeed: 0,
    smash: 0,
    aoa: 0,
    path: 0,
  });
  assert.deepEqual(miss, {
    carry: 129,
    offline: -32,
    clubSpeed: null,
    smash: null,
    aoa: null,
    path: null,
  });
  const good = { carry: 172, clubSpeed: 88, smash: 1.34, aoa: 0, path: 4.7 };
  assert.equal(withoutMissedClubRead(good), good);
});

test("best shots are the 3 longest carries per club", async () => {
  const { bestShots } = await import("../js/stats.js");
  const shots = [70, 90, 80, 60, 100].map((carry) => ({ club: "I7", carry }));
  shots.push({ club: "DR", carry: 150 });
  const best = bestShots(shots)
    .map((s) => s.carry)
    .sort((a, b) => a - b);
  assert.deepEqual(best, [80, 90, 100, 150]);
});

test("best shots skip thin strikes", async () => {
  const { bestShots } = await import("../js/stats.js");
  const usual = new Map([["56", { launch: 30, spin: 8000 }]]);
  const shots = [
    { club: "56", carry: 95, launch: 15, backSpin: 3000 }, // skulled over the green
    { club: "56", carry: 78, launch: 28, backSpin: 9000 },
    { club: "56", carry: 74, launch: 31, backSpin: 8400 },
    { club: "56", carry: 70, launch: 30, backSpin: 7000 },
    { club: "56", carry: 60, launch: 29, backSpin: 8000 },
  ];
  assert.deepEqual(
    bestShots(shots, usual).map((s) => s.carry),
    [78, 74, 70],
  );
});

test("best 50% keeps the longest half of each club's shots, rounded up", async () => {
  const { bestShots } = await import("../js/stats.js");
  const shots = [70, 90, 80, 60, 100].map((carry) => ({ club: "I7", carry }));
  shots.push({ club: "DR", carry: 150 });
  const best = bestShots(shots, new Map(), "half")
    .map((s) => s.carry)
    .sort((a, b) => a - b);
  assert.deepEqual(best, [80, 90, 100, 150]);
  const six = [70, 90, 80, 60, 100, 85].map((carry) => ({ club: "I7", carry }));
  assert.deepEqual(
    bestShots(six, new Map(), "half").map((s) => s.carry),
    [100, 90, 85],
  );
});

test("best 50% skips thin strikes", async () => {
  const { bestShots } = await import("../js/stats.js");
  const usual = new Map([["56", { launch: 30, spin: 8000 }]]);
  const shots = [
    { club: "56", carry: 95, launch: 15, backSpin: 3000 }, // skulled over the green
    { club: "56", carry: 78, launch: 28, backSpin: 9000 },
    { club: "56", carry: 74, launch: 31, backSpin: 8400 },
    { club: "56", carry: 70, launch: 30, backSpin: 7000 },
  ];
  assert.deepEqual(
    bestShots(shots, usual, "half").map((s) => s.carry),
    [78, 74],
  );
});

test("club table keeps each club's clubhead speed range, skipping missed reads", () => {
  const shots = [
    { club: "I7", carry: 150, total: 160, clubSpeed: 80 },
    { club: "I7", carry: 155, total: 165, clubSpeed: 84 },
    { club: "I7", carry: 140, total: 150, clubSpeed: null },
  ];
  const [row] = clubTable(shots);
  assert.equal(row.clubSpeedMin, 80);
  assert.equal(row.clubSpeedMax, 84);
  assert.equal(row.clubSpeed, 82);
});

test("wild clubhead speeds are blanked like missed reads", async () => {
  const { usualClubSpeeds, withoutWildClubSpeed } = await import("../js/parse.js");
  const drives = [78, 80, 81, 79, 82, 80].map((clubSpeed) => ({
    club: "DR",
    clubSpeed,
    ballSpeed: clubSpeed * 1.4,
    smash: 1.4,
  }));
  const misread = { club: "DR", clubSpeed: 109, ballSpeed: 111, smash: 1.02, carry: 150 };
  const usual = usualClubSpeeds([...drives, misread]);
  const wild = withoutWildClubSpeed(misread, usual);
  assert.equal(wild.clubSpeed, null);
  assert.equal(wild.smash, null);
  assert.equal(wild.carry, 150);
  assert.equal(withoutWildClubSpeed(drives[0], usual), drives[0]);
  const half = { club: "DR", clubSpeed: 50 };
  assert.equal(withoutWildClubSpeed(half, usual), half);
});

test("a fast clubhead speed with a matching ball speed is a real swing, not a misread", async () => {
  const { usualClubSpeeds, withoutWildClubSpeed } = await import("../js/parse.js");
  const wedges = [55, 58, 59, 60, 61, 57].map((clubSpeed) => ({
    club: "SW",
    clubSpeed,
    ballSpeed: clubSpeed * 1.04,
  }));
  const usual = usualClubSpeeds(wedges);
  const full = { club: "SW", clubSpeed: 71, ballSpeed: 77.1, carry: 90 };
  assert.equal(withoutWildClubSpeed(full, usual), full);
  const misread = { club: "SW", clubSpeed: 72, ballSpeed: 58.7, carry: 60 };
  assert.equal(withoutWildClubSpeed(misread, usual).clubSpeed, null);
});

test("by session offline yards count misses left and right alike", () => {
  const ses = {
    id: "a",
    date: "2026-12-25T12:00",
    shots: [
      { club: "SW", carry: 60, offline: -4 },
      { club: "SW", carry: 62, offline: 6 },
      { club: "SW", carry: 61, offline: null },
    ],
  };
  const [pt] = progressSeries([ses], "SW", "offline", "avg");
  assert.equal(pt.value, 5);
  assert.equal(pt.min, 4);
  assert.equal(pt.max, 6);
});

test("best shot ever is each club's longest clean carry", () => {
  const usual = new Map([["I7", { launch: 18, spin: 6000 }]]);
  const shots = [
    { club: "I7", carry: 150, launch: 18, backSpin: 6000, day: "Dec 1, 2026" },
    { club: "I7", carry: 170, launch: 10, backSpin: 3000, day: "Dec 2, 2026" },
    { club: "I7", carry: 158, launch: 17, backSpin: 5800, day: "Dec 3, 2026" },
  ];
  const best = bestEver(shots, usual);
  assert.equal(best.length, 1);
  assert.equal(best[0].carry, 158);
  assert.equal(best[0].day, "Dec 3, 2026");
});

test("first panel shows average yards offline, left and right alike", async () => {
  const { patternSummary } = await import("../js/stats.js");
  const sum = patternSummary([
    { club: "I7", carry: 140, offline: -6 },
    { club: "I7", carry: 142, offline: 4 },
    { club: "I7", carry: 141, offline: null },
  ]);
  assert.equal(sum.offline, 5);
});
