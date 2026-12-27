// Gideon's home page. Nothing here talks to a server: the Needs you card and the help chat
// only show sample replies on the page.

// ---------- Starfield (like the app's StarfieldView) ----------
// Stars glimmer in for about two seconds, then reappear somewhere else much later.
// A faint layer underneath keeps the black side reading as a night sky; those stars twinkle slowly in place.
function seeded(seed) {
  let s = BigInt.asUintN(64, BigInt(seed));
  return () => {
    s = BigInt.asUintN(64, s + 0x9E3779B97F4A7C15n);
    let z = s;
    z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n);
    z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94D049BB133111EBn);
    z = z ^ (z >> 31n);
    return Number(z >> 11n) / 2 ** 53;
  };
}

function startStars(canvas) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, fixed = [], count = 36;

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = r.width; h = r.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    count = Math.max(36, Math.round((w * h) / 9000));
    const rnd = seeded(7);
    fixed = Array.from({ length: Math.round(count * 1.4) }, () => ({
      x: rnd() * w, y: rnd() * h, r: 0.4 + rnd() * 0.7, a: 0.08 + rnd() * 0.22,
      // Every faint star twinkles too: slowly, each at its own pace, never fully out.
      phase: rnd() * Math.PI * 2, speed: (Math.PI * 2) / (5 + rnd() * 9), depth: 0.35 + rnd() * 0.35,
    }));
    if (still) draw(0);
  }

  function draw(ms) {
    const now = ms / 1000 + 1000;
    ctx.clearRect(0, 0, w, h);
    for (const s of fixed) {
      const twinkle = still ? 1 : 1 - s.depth * (0.5 + 0.5 * Math.sin(now * s.speed + s.phase));
      ctx.fillStyle = `rgba(255,255,255,${s.a * twinkle})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    if (still) return;
    for (let i = 0; i < count; i++) {
      const star = seeded((i + 1) * 0x9E3779B9);
      const period = 12 + star() * 14;
      const shifted = now + star() * period;
      const cycle = Math.floor(shifted / period);
      const local = shifted - cycle * period;
      const visibleFor = 2.2;
      if (local >= visibleFor) continue;
      const place = seeded((i + 1) * 0xBF58476D + cycle);
      const x = place() * w, y = place() * h;
      const radius = 0.6 + place() * 0.8;
      const peak = 0.3 + place() * 0.34;
      ctx.fillStyle = `rgba(255,255,255,${Math.sin((Math.PI * local) / visibleFor) * peak})`;
      ctx.beginPath(); ctx.arc(x, y, radius * 1.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function frame(ms) { draw(ms); requestAnimationFrame(frame); }

  resize();
  new ResizeObserver(resize).observe(canvas);
  if (!still) requestAnimationFrame(frame);
}

// ---------- Needs you card ----------
// Answering shows what Gideon would say back. Nothing is sent.
function setUpCard() {
  const card = document.getElementById("needs-you");
  if (!card) return;
  const done = card.querySelector(".done");
  card.querySelectorAll(".opts button").forEach((b) =>
    b.addEventListener("click", () => {
      card.classList.add("answered");
      done.innerHTML = `<span>Got it. ${b.dataset.a} <small>A preview of Gideon's reply. Nothing was sent.</small></span>`;
      done.focus();
    })
  );
}

// ---------- Help chat ----------
// Sample answers only. They make no promises about dates, sign-in, privacy or pricing.
const ANSWERS = {
  "What is Gideon?": "Gideon is a chief of staff that lives on your iPhone and your Mac. You hand it work, it keeps track, gets it done and tells you when it needs you.",
  "How do I get it?": "For Mac, use Download for Mac at the top. Gideon for iPhone is in invite-only beta right now: use Join the beta and we'll send you an invite when a spot opens.",
  "Is my data private?": "The privacy page, linked at the bottom, says what Gideon keeps and where. In the app, a chat switched to Local stays on your phone. Nothing you do on this site is sent anywhere.",
  "How much is it?": "Free while it's early: every feature is included. A Pro plan comes later, and early users keep a discount for as long as they stay subscribed. The AI is yours: a plan you already pay for, or a free model that runs on your device.",
  "Do I need a Mac?": "No. On your iPhone alone you can chat, make projects and work on them. You only need a Mac for work that needs one, like building apps on it. Only have a Mac? That works too.",
};

// ---------- Plans: the savings example ----------
// Tasks kept x hours each x hourly rate. Runs on the page only.
function setUpSavings() {
  const box = document.getElementById("savings");
  if (!box) return;
  const tasks = Number(document.getElementById("s-tasks").textContent);
  const hours = document.getElementById("s-hours");
  const rate = document.getElementById("s-rate");
  const money = (n) => n.toLocaleString("en-US", {
    style: "currency", currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  function update() {
    const estimatedWork = tasks * Math.max(0, Number(hours.value) || 0) * Math.max(0, Number(rate.value) || 0);
    const value = Math.round(estimatedWork * 100) / 100;
    document.getElementById("s-value").textContent = money(value);
  }
  hours.addEventListener("input", update);
  rate.addEventListener("input", update);
  update();
}

// ---------- Plans: "I'd pick this" ----------
// Only says thanks on the page. Nothing is sent or saved.
function setUpPlans() {
  document.querySelectorAll(".plan").forEach((plan) => {
    const pick = plan.querySelector(".pick");
    const picked = plan.querySelector(".picked");
    // A plan whose button opens Join the beta has nothing to thank for here.
    if (!pick || !picked || pick.hasAttribute("data-open-beta")) return;
    pick.addEventListener("click", () => {
      plan.classList.add("chosen");
      picked.textContent = pick.dataset.thanks || "Thanks. This is a preview, so nothing was sent.";
      picked.focus();
    });
  });
}

function addChat() {
  const wrap = document.createElement("div");
  wrap.className = "chat";
  wrap.id = "help";
  wrap.innerHTML = `
    <div class="chat-panel" role="dialog" aria-label="Help chat">
      <div class="eyebrow">Help</div>
      <div class="log" role="log" aria-live="polite"><div class="bubble">Hi, I'm Gideon. What can I help with?</div></div>
      <div class="chips">${Object.keys(ANSWERS).map((q) => `<button type="button">${q}</button>`).join("")}</div>
      <div class="chat-foot"><span>Sample answers</span><a href="support.html" data-open-support>Talk to a human</a></div>
    </div>
    <button class="chat-btn" type="button" aria-label="Help chat" aria-expanded="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/></svg>
      <span class="label">Ask Gideon</span>
    </button>`;
  document.body.appendChild(wrap);
  const log = wrap.querySelector(".log");
  const btn = wrap.querySelector(".chat-btn");

  // Opening moves keyboard focus into the chat; closing puts it back on the button.
  function setOpen(open, moveFocus = true) {
    wrap.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    if (!moveFocus) return;
    if (open) wrap.querySelector(".chips button").focus();
    else btn.focus();
  }
  btn.addEventListener("click", () => setOpen(!wrap.classList.contains("open")));
  wrap.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && wrap.classList.contains("open")) setOpen(false);
  });
  wrap.querySelectorAll(".chips button").forEach((b) =>
    b.addEventListener("click", () => {
      const q = b.textContent;
      log.insertAdjacentHTML("beforeend", `<div class="bubble me">${q}</div><div class="bubble">${ANSWERS[q]}</div>`);
      log.scrollTop = log.scrollHeight;
    })
  );
  document.querySelectorAll("[data-open-chat]").forEach((a) =>
    a.addEventListener("click", (e) => { e.preventDefault(); setOpen(true); })
  );
  if (new URLSearchParams(location.search).has("chat")) setOpen(true, false);
}

const APPLE = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-.9-2.4-3.9ZM14 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4Z"/></svg>`;

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".apple").forEach((el) => (el.outerHTML = APPLE));
  document.querySelectorAll("canvas.stars").forEach(startStars);
  setUpCard();
  setUpPlans();
  setUpSavings();
  addChat();
});

// ---------- Gideon for Mac ----------
// Invite-code download gate (private beta) and direct download (once public).
// Nothing downloads before the Terms box is ticked (and invite code verified when in beta).
(function startDownload() {
  const button = document.getElementById("mac-download"), agree = document.getElementById("mac-agree");
  const title = document.getElementById("mac-title"), lead = document.getElementById("mac-lead");
  if (!button || !agree || !title || !lead) return;
  const codeInput = document.getElementById("mac-code");
  const status = document.getElementById("mac-code-status");
  const gate = document.getElementById("mac-invite-gate");
  const endpoint = "https://fjlfxnzklhsesiifzuyq.supabase.co/functions/v1/beta-download";

  // Allow sharing a pre-filled invite link like gideonone.ai/mac.html?code=YOUR-CODE
  if (codeInput && gate) {
    const paramCode = new URLSearchParams(location.search).get("code");
    if (paramCode) {
      codeInput.value = paramCode.trim();
      gate.open = true;
    }
  }
  if (/iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))) {
    lead.textContent = "This one is for your Mac. Open gideonone.ai/mac on your Mac to download it.";
  }

  let busy = false;
  const follow = () => {
    const hasCode = !codeInput || codeInput.value.trim().length >= 4;
    button.disabled = busy || !agree.checked || !hasCode;
  };
  agree.addEventListener("change", follow);
  if (codeInput) codeInput.addEventListener("input", follow);
  window.addEventListener("pageshow", follow);  // a browser going back may bring the tick with it
  follow();

  button.addEventListener("click", async () => {
    if (!agree.checked || busy) return;
    let fileUrl = button.dataset.file || "";
    if (!fileUrl && codeInput) {
      busy = true; follow();
      if (status) status.textContent = "Checking your invite code…";
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: codeInput.value.trim(), agreed: true }),
          signal: AbortSignal.timeout(15_000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) {
          if (status) status.textContent = data.error || "That invite code didn't work. Check it and try again.";
          busy = false; follow();
          return;
        }
        fileUrl = data.url;
        if (status) status.textContent = data.version ? `Verified (build ${data.version}). Starting download…` : "Verified. Starting download…";
      } catch {
        if (status) status.textContent = "Couldn't check your invite code right now. Try again in a minute.";
        busy = false; follow();
        return;
      }
      busy = false; follow();
    }
    if (!fileUrl) return;
    const link = document.createElement("a");
    link.href = fileUrl; link.download = "";
    document.body.append(link); link.click(); link.remove();
    title.innerHTML = "Your download<br>has started";
    lead.textContent = "Look in your Downloads folder for Gideon-for-Mac, open it, and follow the three steps here. Nothing there? Use the button to download it again.";
    const small = button.querySelector("small"); if (small) small.textContent = "Download again";
  });
})();
