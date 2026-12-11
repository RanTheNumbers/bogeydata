// Turns a GSPro practice-range CSV export into plain shot records.
import { isPutt } from "./clubs.js?v=91b9a719b0";

// Our field name -> GSPro column header.
const FIELDS = {
  club: "Club",
  carry: "Carry",
  total: "TotalDistance",
  ballSpeed: "BallSpeed",
  clubSpeed: "ClubSpeed",
  smash: "SmashFactor",
  launch: "VLA",
  hla: "HLA",
  backSpin: "BackSpin",
  sideSpin: "SideSpin",
  peak: "PeakHeight",
  descent: "Decent", // GSPro's spelling
  offline: "Offline",
  path: "Path",
  aoa: "AoA",
  faceToTarget: "FaceToTarget",
  faceToPath: "FaceToPath",
  dynLoft: "DynamicLoft",
};

export const SHOT_KEYS = Object.keys(FIELDS);

export function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function toNumber(raw) {
  if (raw == null || raw === "") return null;
  const n = parseFloat(String(raw).replace(/[^0-9eE+.-]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
}

export function parseGsproCsv(text) {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
  if (lines.length === 0) throw new Error("The file is empty.");
  const header = splitCsvLine(lines[0]);
  const col = {};
  for (const [key, name] of Object.entries(FIELDS)) {
    col[key] = header.findIndex((h) => h.toLowerCase() === name.toLowerCase());
  }
  if (col.club === -1 || col.carry === -1) {
    throw new Error("This doesn't look like a GSPro range export (no Club or Carry column).");
  }

  const shots = [];
  let duplicatesRemoved = 0;
  let previous = null;
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const shot = {};
    for (const key of SHOT_KEYS) {
      const raw = col[key] === -1 ? null : cells[col[key]];
      shot[key] = key === "club" ? (raw || "").toUpperCase() : toNumber(raw);
    }
    if (!shot.club || shot.carry == null || isPutt(shot)) continue;
    // GSPro sometimes writes the same shot twice in a row (roll can differ slightly).
    const sig = [shot.club, shot.carry, shot.ballSpeed, shot.backSpin, shot.clubSpeed].join("|");
    if (sig === previous) {
      duplicatesRemoved++;
      continue;
    }
    previous = sig;
    if (!shot.smash && shot.ballSpeed && shot.clubSpeed) {
      shot.smash = Math.round((shot.ballSpeed / shot.clubSpeed) * 1000) / 1000;
    }
    shots.push(withoutMissedClubRead(shot));
  }
  if (shots.length === 0) throw new Error("No shots found in the file.");
  return { shots, duplicatesRemoved };
}

// "gspro-export12-09-26-18-35-46.csv" -> "2026-12-09T18:35" (MM-DD-YY-HH-MM-SS).
export function dateFromFilename(name) {
  const m = /(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})/.exec(name || "");
  if (!m) return null;
  const [, mo, d, y, h, mi] = m;
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
  return `20${y}-${mo}-${d}T${h}:${mi}`;
}

export function faceMeasured(shots) {
  return shots.some((s) => s.faceToTarget);
}

// A shot whose roll is far longer than its flight almost always had its spin
// misread by the launch monitor (a few hundred rpm), so GSPro's flight is wrong.
export function likelyMisread(shot) {
  return shot.total != null && shot.carry > 0 && shot.total > 1.6 * shot.carry;
}

// When the monitor misses the club, GSPro writes 0 for clubhead speed and the
// numbers built on it. Blank them so they stay out of averages; ball data stays.
const CLUB_READ_KEYS = ["clubSpeed", "smash", "aoa", "path"];

export function withoutMissedClubRead(shot) {
  if (shot.clubSpeed) return shot;
  const out = { ...shot };
  for (const k of CLUB_READ_KEYS) out[k] = null;
  return out;
}
