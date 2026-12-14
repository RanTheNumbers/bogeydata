// Adding a session: pick the player first, then the file, then confirm the date and save.
import { parseGsproCsv, dateFromFilename } from "./parse.js?v=3ea210b17f";
import { esc } from "./charts.js?v=3ea210b17f";
import { plural, slug } from "./format.js?v=3ea210b17f";
import { notifySession } from "./notify.js?v=3ea210b17f";
import * as store from "./store.js?v=3ea210b17f";

const $ = (id) => document.getElementById(id);
let ctx; // { state, players, allSessions, render, remember }
let dropped = null; // files dragged onto the page, waiting for a player pick
let player = null;

export function initUpload(context) {
  ctx = context;
  $("whobtns").addEventListener("click", (e) => {
    const b = e.target.closest("[data-who]");
    if (!b) return;
    player = b.dataset.who;
    $("who").close();
    if (dropped) {
      readFiles(dropped);
      dropped = null;
    } else $("file").click(); // still inside the click, so the browser allows the file picker
  });
  $("whocancel").addEventListener("click", () => {
    dropped = null;
    $("who").close();
  });
  $("file").addEventListener("change", (e) => {
    if (e.target.files.length) readFiles([...e.target.files]);
    e.target.value = "";
  });
  $("uplist").addEventListener("input", (e) => {
    const k = e.target.dataset.k;
    if (k) ctx.state.pending[+e.target.dataset.i][k] = e.target.value;
  });
  $("upsave").addEventListener("click", saveUploads);
  $("upcancel").addEventListener("click", () => $("up").close());
  return startUpload;
}

// Opens the player picker. Files are passed when they were dragged onto the page.
function startUpload(files = null) {
  dropped = files;
  $("whobtns").innerHTML = ctx
    .players()
    .map((n) => `<button type="button" class="btn who" data-who="${esc(n)}">${esc(n)}</button>`)
    .join("");
  $("who").showModal();
}

async function readFiles(files) {
  const pending = [];
  for (const file of files) {
    const item = {
      name: file.name,
      player,
      date: dateFromFilename(file.name) || "",
    };
    try {
      const parsed = parseGsproCsv(await file.text());
      item.shots = parsed.shots;
      item.excluded = [];
    } catch (e) {
      item.error = e.message;
    }
    pending.push(item);
  }
  ctx.state.pending = pending;
  renderUpload();
  $("up").showModal();
}

function renderUpload() {
  $("uptitle").textContent = `Add session for ${player}`;
  $("uplist").innerHTML = ctx.state.pending
    .map((p, i) => {
      if (p.error) return `<li><b>${esc(p.name)}</b><span class="err">${esc(p.error)}</span></li>`;
      const clubs = new Set(p.shots.map((s) => s.club)).size;
      return `<li><b>${esc(p.name)}</b><span>${plural(p.shots.length, "shot")}, ${plural(clubs, "club")}</span>
        <label>Date and time<input type="datetime-local" data-k="date" data-i="${i}" value="${esc(p.date)}" required></label>
        <label class="thought">Optional: Primary swing thought(s):<textarea data-k="thought" data-i="${i}" rows="2">${esc(p.thought || "")}</textarea></label></li>`;
    })
    .join("");
  $("upsave").disabled = !ctx.state.pending.some((p) => !p.error);
  $("upmsg").textContent = "";
}

async function saveUploads() {
  const ok = ctx.state.pending.filter((p) => !p.error);
  if (ok.some((p) => !p.date)) {
    $("upmsg").textContent = "Each file needs a date.";
    return;
  }
  const existing = new Set(ctx.allSessions().map((s) => s.id));
  const skipped = [];
  $("upsave").disabled = true;
  for (const p of ok) {
    const id = `${slug(player)}-${p.date.replace(/\D/g, "")}`;
    if (existing.has(id)) {
      skipped.push(p.name);
      continue;
    }
    const session = {
      player: p.player,
      date: p.date,
      file: p.name,
      uploaded: Date.now(),
      shots: p.shots,
      excluded: p.excluded,
      thought: p.thought?.trim() || null,
    };
    if (store.canSave()) {
      try {
        await store.saveSession(id, session);
        notifySession(session);
      } catch {
        $("upmsg").textContent =
          `Couldn't save ${p.name}. You may only have view access to this page.`;
        $("upsave").disabled = false;
        return;
      }
    } else ctx.state.local.push({ id, ...session });
    existing.add(id);
    ctx.state.player = p.player;
    ctx.remember("player", p.player);
  }
  ctx.state.range = "last";
  if (skipped.length) {
    $("upmsg").textContent = `Already uploaded: ${skipped.join(", ")}`;
    $("upsave").disabled = false;
    ctx.state.pending = ctx.state.pending.filter((p) => skipped.includes(p.name));
  } else $("up").close();
  ctx.render();
}
