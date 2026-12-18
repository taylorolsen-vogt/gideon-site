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
const text = (value) => { const span = document.createElement("span"); span.textContent = value ?? ""; return span.innerHTML; };

function show(signedIn) {
  $("signin").hidden = signedIn; $("admin").hidden = !signedIn; $("signout").hidden = !signedIn;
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

  const people = json.people ?? [];
  $("people-count").textContent = people.length;
  $("people").innerHTML = people.length ? people.map((p) =>
    `<div class="row"><span>${text(p.email)}</span><span class="faint">joined ${when(p.joined)}${p.last_seen ? ` · seen ${when(p.last_seen)}` : " · never signed in"}</span></div>`
  ).join("") : `<span class="muted">Nobody has signed up yet.</span>`;

  const messages = json.messages ?? [];
  $("messages-count").textContent = messages.length;
  $("messages").innerHTML = messages.length ? messages.map((m) =>
    `<div class="message"><div class="row" style="border:0;padding:0"><span class="topic">${text(m.topic ?? "Message")}</span><span class="faint">${when(m.created_at)}</span></div>
     <div class="faint">${text(m.name)} · ${text(m.email)}</div><p>${text(m.message)}</p></div>`
  ).join("") : `<span class="muted">Nothing yet.</span>`;

  const health = json.health;
  if (!health) { $("health").innerHTML = `<span class="muted">No health check yet. Gideon for Mac runs them.</span>`; return; }
  const color = (s) => s === "ok" ? "var(--green)" : s === "warning" ? "var(--orange)" : "#d64545";
  const all = health.items ?? [];
  const problems = all.filter((i) => i.status !== "ok");
  const fine = all.filter((i) => i.status === "ok");
  const name = (area) => ({ works: "Working", security: "Security", data: "Data", tests: "Tests" }[area] ?? (area ? area[0].toUpperCase() + area.slice(1) : "Other"));
  const byArea = (items) => Object.entries(items.reduce((groups, i) => ((groups[i.area] ??= []).push(i), groups), {}));
  const stale = Date.now() - new Date(health.at).getTime() > 26 * 3600 * 1000;
  const item = (i) => `<div class="row"><span><span class="dot" style="background:${color(i.status)}"></span>${text(i.title)}</span><span class="faint">${text(i.detail)}</span></div>`;
  $("health").innerHTML =
    `<div class="faint">Checked ${when(health.at)}${stale ? ` <span class="problem">· more than a day ago: is Gideon for Mac running?</span>` : ""}</div>` +
    (problems.length
      ? byArea(problems).map(([area, items]) => `<h2 style="margin:12px 0 2px">${text(name(area))}</h2>` + items.map(item).join("")).join("")
      : `<div class="row"><span><span class="dot" style="background:var(--green)"></span>Everything checked is fine</span></div>`) +
    (fine.length ? `<details style="margin-top:10px"><summary class="faint" style="cursor:pointer">${fine.length} checks are fine</summary>${fine.map(item).join("")}</details>` : "");
}

$("signin").addEventListener("submit", signIn);
$("signout").addEventListener("click", () => { sessionStorage.removeItem(tokenKey); show(false); });
load();
setInterval(() => { if (sessionStorage.getItem(tokenKey)) load(); }, 60000);
