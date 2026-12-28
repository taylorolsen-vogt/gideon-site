// gideonone.ai/admin: the owner signs in with their Gideon account; the backend's admin function answers only owners.
const backend = "https://fjlfxnzklhsesiifzuyq.supabase.co";
const publishableKey = "sb_publishable_edeAOO1Mo5E58cygxYgh3w_fc1MCY1m";
const tokenKey = "gideon.admin.token";
const $ = (id) => document.getElementById(id);
const when = (iso) => {
  if (!iso) return "";
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  const units = [[86400 * 365, "year"], [86400 * 30, "month"], [86400, "day"], [3600, "hour"], [60, "minute"]];
  for (const [size, name] of units) if (seconds >= size) { const n = Math.floor(seconds / size); return `${n} ${name}${n > 1 ? "s" : ""} ago`; }
  return "just now";
};
const text = (value) => {
  const span = document.createElement("span");
  span.textContent = value ?? "";
  return span.innerHTML.replaceAll('"', "&quot;").replaceAll("'", "&#39;");
};

function show(signedIn) {
  $("signin").hidden = signedIn; $("admin").hidden = !signedIn; $("signout").hidden = !signedIn; $("tabs").hidden = !signedIn;
}

async function signIn(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  $("signin-problem").textContent = "";
  const res = await fetch(`${backend}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.access_token) { $("signin-problem").textContent = "That email and password didn't work."; return; }
  sessionStorage.setItem(tokenKey, json.access_token);
  event.target.reset();
  load();
}

async function load() {
  const token = sessionStorage.getItem(tokenKey);
  if (!token) { show(false); return; }
  show(true);
  const res = await fetch(`${backend}/functions/v1/admin`, {
    method: "POST", headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) { sessionStorage.removeItem(tokenKey); show(false); return; }
  if (!res.ok) { $("problem").textContent = res.status === 403 ? "This account isn't an owner." : `Couldn't load: ${json.error ?? res.status}`; return; }
  $("problem").textContent = "";

  data = json;
  drawInbox(); drawPeople(); drawHealth(); drawNightly();
}

let data = {}, openId = null, selectedNightlyId = null;
const drafts = {}; // what's being written, by conversation, so a refresh or another tab never loses it
const seenKey = "gideon.admin.seen";
const seen = (() => { try { return JSON.parse(localStorage.getItem(seenKey) || "{}"); } catch { return {}; } })();
const saveSeen = () => { try { localStorage.setItem(seenKey, JSON.stringify(seen)); } catch {} };
const latest = (m) => m.replies?.at(-1)?.created_at ?? m.created_at;
const answered = (m) => m.status === "answered";
const unread = (m) => !answered(m) && seen[m.id] !== latest(m);
function markSeen(m) {
  if (!m) return;
  const stamp = latest(m);
  if (seen[m.id] === stamp) return;
  seen[m.id] = stamp;
  saveSeen();
}

function drawInbox() {
  const all = [...(data.messages ?? [])].sort((a, b) => answered(a) - answered(b) || new Date(latest(b)) - new Date(latest(a)));
  $("n-inbox").textContent = all.filter(unread).length || "";
  $("mail").hidden = !all.length; $("nothing").hidden = all.length > 0;
  if (!all.length) return;
  const wide = matchMedia("(min-width: 761px)").matches;
  if (!all.some((m) => m.id === openId)) openId = wide ? all[0].id : null;
  const current = all.find((m) => m.id === openId);
  if (current) markSeen(current);
  $("n-inbox").textContent = all.filter(unread).length || "";
  $("list").innerHTML = all.map((m) => {
    const last = m.replies?.at(-1);
    return `<button data-id="${text(m.id)}" class="${answered(m) ? "done" : ""}" aria-current="${m.id === openId}"><span class="dot" style="background:${unread(m) ? "var(--dot)" : "transparent"}"></span><b>${text(m.name)}</b>
      <span class="faint">${when(latest(m))}</span><span class="peek">${last?.from_us ? "You: " : ""}${text((last?.body ?? m.message).split("\n")[0])}</span></button>`;
  }).join("");
  drawTalk(current);
}

function drawTalk(m) {
  $("mail").classList.toggle("open", !!m);
  if (!m) { $("talk").innerHTML = ""; $("talk").dataset.seen = ""; return; }
  // Redrawn only when something in it changed, so a refresh never moves the cursor or the scroll.
  const seen = `${m.id}|${m.status}|${m.replies?.length ?? 0}`;
  if ($("talk").dataset.seen === seen) return;
  $("talk").dataset.seen = seen;
  const where = { website: "website", app: "app", email: "email" }[m.source] ?? "website";
  const bubble = (at, words, us) => `<div class="bubble ${us ? "us" : ""}"><p>${text(words)}</p><span class="faint">${us ? "You · " : ""}${when(at)}</span></div>`;
  $("talk").innerHTML = `<div class="top"><div><button class="plain back" data-do="back">‹ Inbox</button><b>${text(m.name)}</b> <span class="faint">${text(m.email)}</span>
      <div class="faint">${text(m.topic ?? "Message")} · from the ${where}${m.sent_from ? ` · ${text(m.sent_from)}` : ""}</div></div>
      <button class="plain" data-do="${answered(m) ? "new" : "answered"}">${answered(m) ? "Needs an answer" : "Mark answered"}</button></div>
    <div class="said">${bubble(m.created_at, m.message, false)}${(m.replies ?? []).map((r) => bubble(r.created_at, r.body, r.from_us)).join("")}</div>
    <div class="write"><textarea aria-label="Your answer" placeholder="Answer ${text(m.name)}…"></textarea><div class="row"><button class="button" data-do="reply">Send by email</button><span class="problem" id="talk-problem"></span></div></div>`;
  $("talk").querySelector("textarea").value = drafts[m.id] ?? "";
  const said = $("talk").querySelector(".said"); said.scrollTop = said.scrollHeight;
}

function drawPeople() {
  const people = data.people ?? [], week = (p) => p.last_active && Date.now() - new Date(p.last_active) < 7 * 86400e3;
  const colors = { active: "var(--green)", "setting up": "var(--accent)", new: "var(--accent)", quiet: "var(--dot)" };
  if (!people.length) { $("sum").textContent = ""; $("rows").innerHTML = `<div class="empty" style="display:block">Nobody has signed up yet.</div>`; return; }
  $("sum").textContent = `${data.total ?? people.length} signed up · ${people.filter(week).length} used it this week · ${people.filter((p) => p.stuck_at).length} not finished setting up`;
  $("rows").innerHTML = `<div class="head"><span>Person</span><span>Setup</span><span>Uses it with</span><span class="right">Last active</span></div>` + people.map((p) => {
    const done = p.steps.filter((s) => s.done).length;
    const uses = [p.mac, p.ai].filter(Boolean).map(text).join("<br>") || "Nothing connected";
    return `<div><span class="who"><span class="dot" style="background:${colors[p.state] ?? "var(--faint)"}"></span>${text(p.email)}<br><span class="faint" style="margin-left:17px">${p.projects} project${p.projects === 1 ? "" : "s"} · ${p.finished} finished${p.failed ? ` · <span class="problem">${p.failed} failed</span>` : ""}</span></span>
      <span class="setup" title="${text(p.steps.map((s) => `${s.done ? "✓" : "○"} ${s.title}`).join("\n")).replaceAll('"', "&quot;")}"><span class="bar" role="img" aria-label="${done} of ${p.steps.length} setup steps done">${p.steps.map((s) => `<i class="${s.done ? "on" : ""}"></i>`).join("")}</span><span class="faint">${p.stuck_at ? `Next: ${text(p.stuck_at)}` : "All set up"}</span></span>
      <span class="uses faint">${uses}</span><span class="when right faint">${p.last_active ? when(p.last_active) : "Never"}</span></div>`;
  }).join("");
}

function drawHealth() {
  const health = data.health, items = health?.items ?? [], problems = items.filter((i) => i.status !== "ok"), fine = items.filter((i) => i.status === "ok");
  $("n-health").textContent = problems.length || "";
  if (!health) { $("checks").innerHTML = `<div class="empty">No health check yet. Gideon for Mac runs them.</div>`; return; }
  const stale = Date.now() - new Date(health.at).getTime() > 26 * 3600 * 1000;
  const color = (s) => s === "ok" ? "var(--green)" : s === "warning" ? "var(--dot)" : "#d64545";
  const row = (i) => `<div class="row"><span class="dot" style="background:${color(i.status)}"></span><span>${text(i.title)}</span>${i.detail ? `<span class="faint">${text(i.detail)}</span>` : ""}</div>`;
  const wasOpen = $("checks").querySelector("details")?.open;
  $("checks").innerHTML = (problems.length ? problems.map(row).join("") : `<div class="row"><span class="dot" style="background:var(--green)"></span><span>Everything checked is fine</span></div>`) +
    (fine.length ? `<details ${wasOpen ? "open" : ""}><summary>${fine.length} check${fine.length === 1 ? " is" : "s are"} fine</summary>${fine.map(row).join("")}</details>` : "") +
    `<div class="faint" style="padding-top:12px">Checked ${when(health.at)}${stale ? ` <span class="problem">· more than a day ago: is Gideon for Mac running?</span>` : ""}</div>`;
}

function drawNightly() {
  const reports = data.nightly ?? [];
  const latest = reports[0];
  $("n-nightly").textContent = latest && latest.status !== "ok" ? "!" : "";
  if (!reports.length) {
    $("nightly-card").innerHTML = `<div class="empty">No nightly lifecycle report yet. Run <code>tools/nightly-lifecycle-test.sh</code> or wait for tonight's run.</div>`;
    return;
  }
  if (!reports.some((r) => r.id === selectedNightlyId)) selectedNightlyId = reports[0].id;
  const current = reports.find((r) => r.id === selectedNightlyId) ?? reports[0];
  const color = (s) => s === "ok" ? "var(--green)" : s === "warning" ? "var(--dot)" : "#d64545";
  const options = reports.map((r) => {
    const label = `${r.title}${r.score !== null ? ` (${r.score}% automated)` : ""} · ${when(r.at)}`;
    return `<option value="${text(r.id)}" ${r.id === current.id ? "selected" : ""}>${text(label)}</option>`;
  }).join("");
  $("nightly-card").innerHTML =
    `<div class="nightly-bar">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="dot" style="background:${color(current.status)}"></span>
        <select id="nightly-pick" aria-label="Select nightly report">${options}</select>
        <span class="faint">${when(current.at)}</span>
      </div>
      <button class="button" id="nightly-copy" type="button">Copy plain text</button>
    </div>
    <pre class="nightly-pre" id="nightly-pre">${text(current.text || "(Empty report)")}</pre>`;
  $("nightly-pick").addEventListener("change", (e) => { selectedNightlyId = e.target.value; drawNightly(); });
  $("nightly-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(current.text || "");
      $("nightly-copy").textContent = "Copied";
      setTimeout(() => { if ($("nightly-copy")) $("nightly-copy").textContent = "Copy plain text"; }, 1800);
    } catch {}
  });
}

function showTab(name) {
  const tab = ["inbox", "people", "health", "nightly"].includes(name) ? name : "inbox";
  for (const b of $("tabs").children) { const on = b.dataset.tab === tab; b.setAttribute("aria-selected", String(on)); $(b.dataset.tab).hidden = !on; }
  if (location.hash.slice(1) !== tab) history.replaceState(null, "", `#${tab}`);
}
$("tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) showTab(b.dataset.tab); });
window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));

$("list").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  openId = b.dataset.id;
  markSeen((data.messages ?? []).find((m) => m.id === openId));
  drawInbox();
});
$("talk").addEventListener("input", (e) => { if (e.target.matches("textarea")) drafts[openId] = e.target.value; });
// Answering a message, or marking one.
$("talk").addEventListener("click", async (event) => {
  const button = event.target, what = button.dataset?.do, id = openId;
  if (!what) return;
  if (what === "back") { openId = null; drawInbox(); return; }
  button.disabled = true; $("talk-problem").textContent = "";
  const res = await fetch(`${backend}/functions/v1/admin`, {
    method: "POST", headers: { apikey: publishableKey, Authorization: `Bearer ${sessionStorage.getItem(tokenKey)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: what, id, text: drafts[id] }),
  }).catch(() => null);
  const answer = await res?.json().catch(() => ({})) ?? {};
  button.disabled = false;
  if (!res?.ok) { $("talk-problem").textContent = answer.error ?? "That didn't go through. Try again."; return; }
  if (what === "reply") delete drafts[id];
  if (what === "new") { delete seen[id]; saveSeen(); }
  $("talk").dataset.seen = "";
  await load();
  if (answer.note) $("problem").textContent = answer.note;
});

$("signin").addEventListener("submit", signIn);
$("signout").addEventListener("click", () => { sessionStorage.removeItem(tokenKey); show(false); });
load();
setInterval(() => { if (sessionStorage.getItem(tokenKey)) load(); }, 60000);
showTab(location.hash.slice(1));
