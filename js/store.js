// Shared session storage in a Supabase table, through its REST API.
// Table "sessions": id, player, date, file, uploaded, shots (jsonb), excluded (jsonb), thought.
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js?v=29447c1814";

let report = () => {};

function headers(extra = {}) {
  const h = { apikey: SUPABASE_KEY, "Content-Type": "application/json", ...extra };
  // Older projects use a JWT anon key, which also goes in Authorization.
  if (!SUPABASE_KEY.startsWith("sb_")) h.Authorization = `Bearer ${SUPABASE_KEY}`;
  return h;
}

async function api(path, { method = "GET", body, prefer } = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: headers(prefer ? { Prefer: prefer } : {}),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Database error ${res.status}`);
  return method === "GET" ? res.json() : null;
}

export const canSave = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

async function refresh() {
  report(await api("sessions?select=*"));
}

export async function connect({ onSessions, onStatus }) {
  if (!canSave()) {
    onStatus("offline");
    return;
  }
  report = onSessions;
  try {
    await refresh();
    onStatus("ready");
  } catch {
    onStatus("error");
    return;
  }
  // Pick up sessions someone else added while this tab was in the background.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh().catch(() => {});
  });
}

export async function saveSession(id, session) {
  await api("sessions", { method: "POST", body: { id, ...session }, prefer: "return=minimal" });
  await refresh();
}

export async function setExcluded(id, excluded) {
  await api(`sessions?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { excluded },
    prefer: "return=minimal",
  });
  await refresh();
}

export async function deleteSession(id) {
  await api(`sessions?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
  await refresh();
}
