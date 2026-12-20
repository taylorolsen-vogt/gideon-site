// Talk to a human: a small form that saves the message on Gideon's backend and emails it to a person.
// Any link or button marked data-open-support opens it, including ones added to the page later (the help chat).
const supportEndpoint = "https://fjlfxnzklhsesiifzuyq.supabase.co/functions/v1/support";
let supportDialog = null;

function buildSupportForm() {
  const dialog = document.createElement("dialog");
  dialog.className = "support-dialog";
  dialog.setAttribute("aria-labelledby", "support-title");
  dialog.innerHTML = `
    <header>
      <h2 id="support-title">Talk to a human</h2>
      <button class="support-close" type="button">Close</button>
    </header>
    <form>
      <label>Name <input name="name" autocomplete="name" maxlength="100" required></label>
      <label>Email <input name="email" type="email" autocomplete="email" maxlength="254" required></label>
      <label>Topic <span>(optional)</span>
        <select name="topic">
          <option value="">Choose a topic</option>
          <option>Getting started</option>
          <option>A problem</option>
          <option>Plans</option>
          <option>Something else</option>
        </select>
      </label>
      <label>Message <textarea name="message" rows="4" maxlength="4000" required></textarea></label>
      <p class="support-note">A person reads every message and replies by email. Keep passwords, sign-in codes and AI keys out of it.</p>
      <button class="support-send" type="submit">Send message</button>
    </form>
    <p class="support-status" role="status" tabindex="-1"></p>
  `;
  document.body.appendChild(dialog);

  const form = dialog.querySelector("form");
  const send = form.querySelector("button[type=submit]");
  const status = dialog.querySelector(".support-status");
  dialog.querySelector(".support-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    status.textContent = "Sending…";
    try {
      const response = await fetch(supportEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
        signal: AbortSignal.timeout(20_000),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok && result.sent === true) {
        status.textContent = "Sent. A person will reply to you by email.";
      } else if (response.status === 502 && result.saved === true) {
        status.textContent = "We saved your message, but couldn't pass it on to a person just now. To be sure it reaches someone soon, also email support@gideonone.ai.";
      } else if (response.status === 429) {
        status.textContent = "That's a lot of messages in a short time. Please try again in an hour.";
        return;
      } else if (response.status === 400) {
        status.textContent = "Check your name, email and message, then try again.";
        return;
      } else {
        throw new Error("Support unavailable");
      }
      form.reset();
      form.hidden = true;
      if (dialog.open) status.focus();
    } catch {
      status.textContent = "Your message didn't go through. Please try again in a few minutes, or email support@gideonone.ai.";
    } finally {
      send.disabled = false;
    }
  });
  return dialog;
}

document.addEventListener("click", (event) => {
  const opener = event.target.closest?.("[data-open-support]");
  if (!opener || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (typeof HTMLDialogElement === "undefined") return; // very old browsers follow the link to the Support page
  event.preventDefault();
  supportDialog ??= buildSupportForm();
  const form = supportDialog.querySelector("form");
  if (form.hidden) {
    supportDialog.querySelector(".support-status").textContent = "";
    form.hidden = false;
  }
  supportDialog.showModal();
  supportDialog.querySelector("input[name=name]").focus();
});

// Join the beta: the same inbox, its own topic. People say what they'd use Gideon for and which devices they have.
let betaDialog = null;

function buildBetaForm() {
  const dialog = document.createElement("dialog");
  dialog.className = "support-dialog";
  dialog.setAttribute("aria-labelledby", "beta-title");
  dialog.innerHTML = `
    <header>
      <h2 id="beta-title">Join the beta</h2>
      <button class="support-close" type="button">Close</button>
    </header>
    <form>
      <label>Name <input name="name" autocomplete="name" maxlength="100" required></label>
      <label>Email <input name="email" type="email" autocomplete="email" maxlength="254" required></label>
      <label>What you'd use <select name="devices" required>
          <option value="">Choose one</option>
          <option>Both, Mac and iPhone</option>
          <option>Just my Mac</option>
          <option>Just my iPhone</option>
        </select>
      </label>
      <label>What would you hand Gideon first? <textarea name="use" rows="3" maxlength="3500" required></textarea></label>
      <p class="support-note">A person reads every request. We'll email you when there's a spot in the beta.</p>
      <button class="support-send" type="submit">Ask to join</button>
    </form>
    <p class="support-status" role="status" tabindex="-1"></p>
  `;
  document.body.appendChild(dialog);

  const form = dialog.querySelector("form");
  const send = form.querySelector("button[type=submit]");
  const status = dialog.querySelector(".support-status");
  dialog.querySelector(".support-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    status.textContent = "Sending…";
    const fields = Object.fromEntries(new FormData(form));
    const body = {
      name: fields.name,
      email: fields.email,
      topic: "Join the beta",
      message: `Devices: ${fields.devices}\n\nWhat they'd hand Gideon first:\n${fields.use}`,
    };
    try {
      const response = await fetch(supportEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      const result = await response.json().catch(() => ({}));
      if ((response.ok && result.sent === true) || (response.status === 502 && result.saved === true)) {
        status.textContent = "You're on the list. We'll email you when there's a spot.";
      } else if (response.status === 429) {
        status.textContent = "That's a lot of requests in a short time. Please try again in an hour.";
        return;
      } else if (response.status === 400) {
        status.textContent = "Check your name, email and answers, then try again.";
        return;
      } else {
        throw new Error("Beta sign-up unavailable");
      }
      form.reset();
      form.hidden = true;
      if (dialog.open) status.focus();
    } catch {
      status.textContent = "That didn't go through. Please try again in a few minutes, or email support@gideonone.ai.";
    } finally {
      send.disabled = false;
    }
  });
  return dialog;
}

document.addEventListener("click", (event) => {
  const opener = event.target.closest?.("[data-open-beta]");
  if (!opener || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (typeof HTMLDialogElement === "undefined") return;
  event.preventDefault();
  betaDialog ??= buildBetaForm();
  const form = betaDialog.querySelector("form");
  if (form.hidden) {
    betaDialog.querySelector(".support-status").textContent = "";
    form.hidden = false;
  }
  betaDialog.showModal();
  betaDialog.querySelector("input[name=name]").focus();
});

// gideonone.ai/#beta opens Join the beta directly: one link to share.
function openBetaFromLink() {
  if (location.hash !== "#beta" || typeof HTMLDialogElement === "undefined") return;
  betaDialog ??= buildBetaForm();
  if (!betaDialog.open) betaDialog.showModal();
}
window.addEventListener("hashchange", openBetaFromLink);
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", openBetaFromLink);
else openBetaFromLink();
