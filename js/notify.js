// Emails Luke when a session is added, through FormSubmit (formsubmit.co), which forwards
// a posted form to an inbox with no account or server of our own.
import { NOTIFY_URL } from "./config.js?v=33a37442fb";
import { clubName, compareClubs } from "./clubs.js?v=33a37442fb";
import { fmtLong, plural } from "./format.js?v=33a37442fb";

export function sessionEmail({ player, date, shots, thought }) {
  const clubs = [...new Set(shots.map((s) => s.club))].sort(compareClubs).map(clubName);
  return {
    _subject: `Bogey Data: ${player} added a session`,
    _template: "table",
    _captcha: "false",
    Player: player,
    Date: fmtLong(date),
    Shots: plural(shots.length, "shot"),
    Clubs: clubs.join(", "),
    "Swing thought": thought || "–",
    Site: "https://bogeydata.com",
  };
}

// keepalive lets the request finish even if the page is closed right after saving.
export function notifySession(session) {
  if (!NOTIFY_URL) return;
  fetch(NOTIFY_URL, {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(sessionEmail(session)),
  }).catch(() => {});
}
