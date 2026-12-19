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

  const people = json.people ?? [], messages = json.messages ?? [], waiting = messages.filter((m) => m.status !== "answered");
  const states = { active: ["Active", "var(--green)"], "setting up": ["Setting up", "var(--accent)"], new: ["New", "var(--accent)"], quiet: ["Gone quiet", "var(--orange)"] };
  const stat = (n, label) => `<div class="card"><div class="stat">${n}</div><div>${label}</div></div>`;
  $("summary").innerHTML = stat(json.total ?? people.length, "signed up") + stat(people.filter((p) => p.last_active && Date.now() - new Date(p.last_active) < 7 * 86400e3).length, "used it this week") +
    stat(people.filter((p) => p.stuck_at).length, "not finished setting up") + stat(waiting.length, waiting.length === 1 ? "message to answer" : "messages to answer");

  // Opened rows stay open when the page refreshes itself.
  const open = new Set([...document.querySelectorAll("details.person[open]")].map((d) => d.dataset.email));
  $("people-count").textContent = people.length;
  $("people").innerHTML = people.length ? people.map((p) => {
    const [label, color] = states[p.state] ?? [p.state, "var(--faint)"];
    const facts = [p.mac && `Mac: ${p.mac}`, p.ai && `AI: ${p.ai}`, `${p.projects} project${p.projects === 1 ? "" : "s"}`, `${p.finished} task${p.finished === 1 ? "" : "s"} finished by Gideon`,
      p.failed > 0 && `${p.failed} failed repl${p.failed === 1 ? "y or run" : "ies or runs"} in two weeks`, `Joined ${when(p.joined)}`].filter(Boolean);
    return `<details class="person" data-email="${text(p.email).replaceAll('"', "&quot;")}" ${open.has(p.email) ? "open" : ""}><summary><span><span class="dot" style="background:${color}"></span>${text(p.email)}</span>
      <span class="faint">${label}${p.stuck_at ? ` · next: ${text(p.stuck_at)}` : ""}${p.last_active ? ` · ${when(p.last_active)}` : ""}</span></summary>
      <div class="steps">${p.steps.map((s) => `<div class="${s.done ? "" : "open"}">${s.done ? "✓" : "○"} ${text(s.title)}</div>`).join("")}
      <div class="faint">${facts.map(text).join(" · ")}</div></div></details>`;
  }).join("") : `<span class="muted">Nobody has signed up yet.</span>`;

  // Not while an answer is being written: a refresh would throw the words away.
  if (![...document.querySelectorAll("#messages textarea")].some((t) => t.value.trim())) {
    $("messages-count").textContent = waiting.length || "";
    // Newest activity first, whatever still needs an answer above the rest.
    const latest = (m) => new Date(m.replies?.at(-1)?.created_at ?? m.created_at).getTime();
    const byLatest = (list) => [...list].sort((a, b) => latest(b) - latest(a));
    const where = { website: "Website", app: "App", email: "Email" };
    const opened = new Set([...document.querySelectorAll("details.talk[open]")].map((d) => d.dataset.id));
    const said = (from, at, words, us) => `<div class="said ${us ? "us" : ""}"><div class="faint">${text(from)} · ${when(at)}</div><p>${text(words)}</p></div>`;
    $("messages").innerHTML = messages.length ? [...byLatest(waiting), ...byLatest(messages.filter((m) => m.status === "answered"))].map((m) => {
      const done = m.status === "answered", replies = m.replies ?? [], last = replies.at(-1);
      return `<details class="talk message" data-id="${text(m.id)}" ${opened.has(m.id) ? "open" : ""}><summary>
        <span><span class="dot" style="background:${done ? "var(--line)" : "var(--orange)"}"></span><b>${text(m.name)}</b> <span class="faint">${text(m.topic ?? "Message")} · ${where[m.source] ?? "Website"}</span>
        <span class="peek">${last?.from_us ? "You: " : ""}${text((last?.body ?? m.message).split("\n")[0])}</span></span><span class="faint">${when(last?.created_at ?? m.created_at)}</span></summary>
       <div class="faint">${text(m.email)}${m.sent_from ? ` · ${text(m.sent_from)}` : ""}</div>
       ${said(m.name, m.created_at, m.message, false)}${replies.map((r) => said(r.from_us ? "You" : m.name, r.created_at, r.body, r.from_us)).join("")}
       <textarea aria-label="Your answer" placeholder="Write an answer…"></textarea>
       <div class="actions"><button class="button small" data-do="reply">Send by email</button><button class="plain" data-do="${done ? "new" : "answered"}">${done ? "Needs an answer" : "Mark answered"}</button><span class="problem"></span></div></details>`;
    }).join("") : `<span class="muted">Nothing yet.</span>`;
  }

  $("projects").innerHTML = (json.projects ?? []).map((p) =>
    `<div class="row"><span>${text(p.name)}<div class="faint">${p.now ? `Now: ${text(p.now)}` : p.steps ? "Every step is done" : "No plan yet"}</div></span>
     <span class="faint" style="text-align:right;white-space:nowrap">${p.steps ? `${p.done} of ${p.steps} steps` : ""}<br>${p.waiting ? `<span class="problem">${p.waiting} waiting on you</span>` : p.working ? "Gideon's on it" : "Paused"}</span></div>`
  ).join("") || `<span class="muted">No active projects.</span>`;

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
    (fine.length ? `<details style="margin-top:10px"><summary class="faint" style="cursor:pointer">${fine.length} check${fine.length === 1 ? " is" : "s are"} fine</summary>${fine.map(item).join("")}</details>` : "");
}

// Answering a message, or marking one.
$("messages").addEventListener("click", async (event) => {
  const what = event.target.dataset?.do, box = event.target.closest(".message");
  if (!what || !box) return;
  const field = box.querySelector("textarea"), problem = box.querySelector(".problem");
  event.target.disabled = true; problem.textContent = "";
  const res = await fetch(`${backend}/functions/v1/admin`, {
    method: "POST", headers: { apikey: publishableKey, Authorization: `Bearer ${sessionStorage.getItem(tokenKey)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: what, id: box.dataset.id, text: field?.value }),
  }).catch(() => null);
  const json = await res?.json().catch(() => ({})) ?? {};
  event.target.disabled = false;
  if (!res?.ok) { problem.textContent = json.error ?? "That didn't go through. Try again."; return; }
  if (field) field.value = "";
  await load();
  if (json.note) $("problem").textContent = json.note;
});

$("signin").addEventListener("submit", signIn);
$("signout").addEventListener("click", () => { sessionStorage.removeItem(tokenKey); show(false); });
load();
setInterval(() => { if (sessionStorage.getItem(tokenKey)) load(); }, 60000);
