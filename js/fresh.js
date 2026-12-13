// Reloads a tab left open across a deploy, so it never runs old code.
// The deployed version is the ?v= stamp on app.js in index.html (see tools/stamp.py).
const running = new URL(import.meta.url).searchParams.get("v");

async function deployedVersion() {
  const res = await fetch(`./?check=${Date.now()}`, { cache: "no-store" });
  const html = await res.text();
  return html.match(/js\/app\.js\?v=([0-9a-f]+)/)?.[1] ?? null;
}

async function reloadIfStale() {
  if (!running || document.querySelector("dialog[open]")) return;
  const latest = await deployedVersion().catch(() => null);
  if (latest && latest !== running) location.reload();
}

export function watchForNewVersion() {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") reloadIfStale();
  });
  window.addEventListener("focus", reloadIfStale);
  setInterval(reloadIfStale, 30 * 60 * 1000);
}
