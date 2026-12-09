/* 404 Stays concierge chat widget. Talks to /api/chat (Workers AI) and sends
   enquiries to /api/enquiry, the same endpoint as the site's forms, so every
   chat lead lands in the booking engine and the 404 CRM. No dependencies. */
(function () {
  "use strict";
  if (window.__staysChat) return;
  window.__staysChat = true;

  var KEY = "stays-chat-v1";
  // Works on 404stays.com and, embedded by script tag, on the booking-engine
  // and property sites: API calls go to wherever this script was loaded from.
  var me = document.currentScript && document.currentScript.src;
  var API = me ? new URL(me).origin : "";
  // Styles are inlined by scripts/build.mjs so the widget looks the same on any site.
  var CSS = ".cc-panel,.cc-launch,.cc-tease{font-family:Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Arial,sans-serif;box-sizing:border-box}.cc-panel *,.cc-panel *::before,.cc-panel *::after{box-sizing:border-box}.cc-panel p{margin:0}.cc-panel .sr,.cc-panel .hp{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.cc-launch{position:fixed;right:20px;bottom:20px;z-index:60;display:flex;align-items:center;gap:.55em;height:52px;padding:0 20px 0 16px;border:1px solid #181818;border-radius:26px;background:#181818;color:#fff;font:500 .78rem/1 Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;box-shadow:0 12px 32px rgba(24,24,24,.22);transition:transform .2s,background .2s}.cc-launch:hover{background:#2a2a2a;transform:translateY(-1px)}.cc-launch svg{width:22px;height:22px}.cc-launch[hidden],.cc-tease[hidden],.cc-panel[hidden],.cc-chips[hidden],.cc-err[hidden]{display:none}body:has(.sticky-book.show) .cc-launch,body:has(.sticky-book.show) .cc-tease{bottom:96px}.cc-tease{position:fixed;right:20px;bottom:84px;z-index:60;max-width:240px;padding:12px 16px;border:1px solid #e4ded3;background:#fff;color:#181818;font:400 .9rem/1.4 Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Arial,sans-serif;text-align:left;cursor:pointer;box-shadow:0 10px 30px rgba(24,24,24,.12);animation:cc-in .3s ease}body:has(.sticky-book.show) .cc-tease{bottom:160px}.cc-panel{position:fixed;right:20px;bottom:20px;z-index:80;width:380px;max-width:calc(100vw - 40px);height:min(620px,calc(100vh - 40px));display:flex;flex-direction:column;background:#F5F2EC;border:1px solid #e4ded3;box-shadow:0 24px 60px rgba(24,24,24,.25);animation:cc-in .25s ease}@keyframes cc-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}.cc-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;background:#181818;color:#fff}.cc-title{margin:0;font:500 1.35rem/1.1 \"Cormorant Garamond\",Georgia,\"Times New Roman\",serif}.cc-sub{margin:.2em 0 0;font-size:.74rem;letter-spacing:.12em;text-transform:uppercase;color:#d9c9a8}.cc-close{width:36px;height:36px;border:0;background:transparent;color:#fff;font-size:1.7rem;line-height:1;cursor:pointer}.cc-log{flex:1;overflow-y:auto;padding:18px 16px 8px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}.cc-msg{max-width:86%;padding:11px 14px;font-size:.93rem;line-height:1.5;word-wrap:break-word}.cc-bot{align-self:flex-start;background:#fff;border:1px solid #e4ded3}.cc-user{align-self:flex-end;background:#181818;color:#fff}.cc-msg a{color:inherit;text-decoration-color:#A6926E;text-underline-offset:3px}.cc-typing{display:flex;gap:4px;padding:14px}.cc-typing span{width:6px;height:6px;border-radius:50%;background:#6b6761;animation:cc-dot 1s infinite}.cc-typing span:nth-child(2){animation-delay:.15s}.cc-typing span:nth-child(3){animation-delay:.3s}@keyframes cc-dot{0%,80%,100%{opacity:.25}40%{opacity:1}}.cc-book{display:flex;flex-direction:column;gap:6px;margin-top:10px}.cc-bookbtn{display:flex;justify-content:space-between;gap:10px;padding:10px 12px;background:#181818;color:#fff!important;text-decoration:none;font-size:.85rem}.cc-bookbtn strong{font-weight:600}.cc-chips{display:flex;flex-wrap:wrap;gap:6px;padding:4px 16px 10px}.cc-chip{padding:8px 12px;border:1px solid #181818;background:transparent;color:#181818;font:400 .82rem/1.2 Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Arial,sans-serif;border-radius:18px;cursor:pointer}.cc-chip:hover{background:#181818;color:#fff}.cc-input{display:flex;align-items:flex-end;gap:8px;margin:0 12px;padding:8px 8px 8px 14px;background:#fff;border:1px solid #e4ded3}.cc-input textarea{flex:1;resize:none;border:0;outline:0;background:transparent;font:400 16px/1.45 Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Arial,sans-serif;color:#181818;max-height:120px;padding:6px 0}.cc-input button{flex:none;width:38px;height:38px;border:0;background:#181818;color:#fff;cursor:pointer}.cc-input button svg{width:20px;height:20px}.cc-foot{margin:0;padding:8px 16px 12px;font-size:.78rem;color:#6b6761;text-align:center}.cc-foot a{color:#181818}.cc-form{align-self:stretch;display:flex;flex-direction:column;gap:9px;padding:14px;background:#fff;border:1px solid #e4ded3}.cc-form-title{margin:0 0 2px;font:500 1.15rem/1.2 \"Cormorant Garamond\",Georgia,\"Times New Roman\",serif}.cc-form label{display:flex;flex-direction:column;gap:3px;font-size:.75rem;letter-spacing:.06em;text-transform:uppercase;color:#6b6761}.cc-form input,.cc-form select{width:100%;min-width:0;min-height:40px;padding:8px 10px;border:1px solid #e4ded3;background:#fff;font:400 16px/1.2 Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Arial,sans-serif;color:#181818;border-radius:0;text-transform:none;letter-spacing:0}.cc-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.cc-form .cc-check{flex-direction:row;align-items:flex-start;gap:8px;text-transform:none;letter-spacing:0;font-size:.8rem;line-height:1.4}.cc-form .cc-check input{flex:none;width:16px;height:16px;min-height:0;margin:2px 0 0;padding:0;accent-color:#181818}.cc-err{margin:0;color:#9a4b3a;font-size:.85rem}.cc-send{min-height:44px;border:0;background:#181818;color:#fff;font:500 .78rem/1 Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}.cc-send:disabled{opacity:.6}@media (max-width:640px){.cc-launch{right:14px;bottom:14px;height:48px;padding:0 16px 0 13px}.cc-launch span{display:none}.cc-launch{width:52px;height:52px;padding:0;justify-content:center}.cc-tease{right:14px;bottom:76px}.cc-panel{inset:0;width:100%;max-width:none;height:100%;height:100dvh;border:0}html.cc-on,html.cc-on body{overflow:hidden}.cc-foot{padding-bottom:calc(12px + env(safe-area-inset-bottom))}}";
  if (CSS.indexOf("cc-") !== -1 && !document.getElementById("cc-style")) {
    var st = document.createElement("style"); st.id = "cc-style"; st.textContent = CSS; document.head.appendChild(st);
  }
  var PHONE = "(404) 224-9254";
  var GREETING = "Hi, welcome to 404 Stays. I can check dates and prices, help you pick a home, or pass your details to the team. What brings you to Atlanta?";
  var CHIPS = [
    ["Check my dates", "I'd like to check availability for my dates."],
    ["Corporate or insurance stay", "I'm looking for a corporate or insurance relocation stay."],
    ["Which home suits a family?", "Which home would suit a family?"],
    ["Talk to the team", "I'd like to speak to someone on the team."]
  ];

  var state = { open: false, messages: [], busy: false, formShown: false, sent: false, teased: false };
  try { var saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (saved && Array.isArray(saved.messages)) { state.messages = saved.messages.slice(-30); state.sent = !!saved.sent; state.teased = !!saved.teased; } } catch (e) {}
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify({ messages: state.messages.slice(-30), sent: state.sent, teased: state.teased })); } catch (e) {} }

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function track(name, params) {
    try { if (window.gtag) window.gtag("event", name, params || {}); } catch (e) {}
    try { if (window.fbq && name === "generate_lead") window.fbq("track", "Lead", { content_name: "chat" }); } catch (e) {}
  }

  /* Escape, then turn URLs into links. Booking links get a short label. */
  function format(text) {
    var html = esc(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/(https?:\/\/[^\s<)]+[^\s<).,!?])/g, function (u) {
      var raw = u.replace(/&amp;/g, "&");
      var label = /\/book\?/.test(raw) ? "Book now" : raw.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
      var same = raw.indexOf(location.origin) === 0 || /^https?:\/\/(www\.)?404stays\.com/.test(raw);
      return '<a href="' + esc(raw) + '"' + (same ? "" : ' target="_blank" rel="noopener"') + ">" + esc(label) + "</a>";
    });
    return html.replace(/\n/g, "<br>");
  }

  /* ---------- markup ---------- */
  var launch = el("button", "cc-launch");
  launch.type = "button";
  launch.setAttribute("aria-label", "Chat with 404 Stays");
  launch.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span>Ask us</span>';

  var tease = el("button", "cc-tease", "Questions about a stay? Ask here.");
  tease.type = "button";
  tease.hidden = true;

  var panel = el("section", "cc-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "404 Stays concierge");
  panel.hidden = true;
  panel.innerHTML =
    '<header class="cc-head"><div><p class="cc-title">404 Stays Concierge</p><p class="cc-sub">Dates, prices and longer stays</p></div>' +
    '<button type="button" class="cc-close" aria-label="Close chat">&times;</button></header>' +
    '<div class="cc-log" aria-live="polite"></div>' +
    '<div class="cc-chips"></div>' +
    '<form class="cc-input" autocomplete="off"><label class="sr" for="cc-text">Your message</label>' +
    '<textarea id="cc-text" rows="1" maxlength="800" placeholder="Ask about dates or homes"></textarea>' +
    '<button type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form>' +
    '<p class="cc-foot">Prefer to talk? Call or text <a href="tel:+14042249254">' + PHONE + "</a></p>";

  var log = panel.querySelector(".cc-log");
  var chips = panel.querySelector(".cc-chips");
  var form = panel.querySelector(".cc-input");
  var input = panel.querySelector("textarea");

  function scroll() { log.scrollTop = log.scrollHeight; }

  function bubble(role, text, links) {
    var b = el("div", "cc-msg cc-" + role);
    b.innerHTML = format(text);
    if (links && links.length) {
      var row = el("div", "cc-book");
      links.slice(0, 4).forEach(function (l) {
        if (b.innerHTML.indexOf(esc(l.url)) !== -1) return;
        var a = el("a", "cc-bookbtn");
        a.href = l.url; a.target = "_blank"; a.rel = "noopener";
        a.innerHTML = "<span>" + esc(l.home) + "</span><strong>" + esc(l.total) + "</strong>";
        a.addEventListener("click", function () { track("begin_checkout", { source: "chat", home: l.home }); });
        row.appendChild(a);
      });
      if (row.children.length) b.appendChild(row);
    }
    log.appendChild(b);
    scroll();
    return b;
  }

  function renderChips() {
    chips.innerHTML = "";
    if (state.messages.some(function (m) { return m.role === "user"; })) { chips.hidden = true; return; }
    chips.hidden = false;
    CHIPS.forEach(function (c) {
      var b = el("button", "cc-chip", c[0]);
      b.type = "button";
      b.addEventListener("click", function () {
        if (c[0] === "Talk to the team") { send(c[1], true); return; }
        send(c[1]);
      });
      chips.appendChild(b);
    });
  }

  function renderAll() {
    log.innerHTML = "";
    bubble("bot", GREETING);
    state.messages.forEach(function (m) { bubble(m.role === "user" ? "user" : "bot", m.content, m.links); });
    if (state.sent) bubble("bot", "Thanks, the team has your details and will be in touch shortly.");
    renderChips();
  }

  /* ---------- enquiry form inside the chat ---------- */
  function lastStay() {
    for (var i = state.messages.length - 1; i >= 0; i--) {
      var ls = state.messages[i].links || [];
      for (var j = 0; j < ls.length; j++) {
        try { var u = new URL(ls[j].url); return { start: u.searchParams.get("checkIn") || "", end: u.searchParams.get("checkOut") || "", guests: u.searchParams.get("guests") || "", home: ls[j].home }; } catch (e) {}
      }
    }
    return {};
  }
  function guessType() {
    var t = state.messages.map(function (m) { return m.role === "user" ? m.content : ""; }).join(" ").toLowerCase();
    if (/insurance|claim|adjuster|ale\b|displaced|relocation/.test(t)) return "insurance";
    if (/corporate|company|business|work team|crew|contractor|employee/.test(t)) return "corporate";
    if (/group|wedding|team of|reunion/.test(t)) return "group";
    return "stay";
  }
  function transcript() {
    return state.messages.slice(-14).map(function (m) { return (m.role === "user" ? "Guest: " : "Concierge: ") + m.content; }).join("\n").slice(0, 2900);
  }

  function showForm() {
    if (state.formShown || state.sent) return;
    state.formShown = true;
    var s = lastStay();
    var today = new Date().toISOString().slice(0, 10);
    var type = guessType();
    var f = el("form", "cc-form");
    f.noValidate = true;
    f.innerHTML =
      '<p class="cc-form-title">Send your details to the team</p>' +
      '<label>Name<input name="name" required autocomplete="name"></label>' +
      '<label>Email<input name="email" type="email" required autocomplete="email"></label>' +
      '<label>Phone<input name="phone" type="tel" required autocomplete="tel"></label>' +
      '<div class="cc-row"><label>Arrival<input name="start" type="date" min="' + today + '" required value="' + esc(s.start || "") + '"></label>' +
      '<label>Departure<input name="end" type="date" min="' + today + '" value="' + esc(s.end || "") + '"></label></div>' +
      '<div class="cc-row"><label>Guests<input name="occupants" type="number" min="1" max="500" value="' + esc(s.guests || "2") + '"></label>' +
      '<label>Type of stay<select name="enquiryType">' +
      [["stay", "Personal stay"], ["corporate", "Corporate"], ["insurance", "Insurance"], ["group", "Group"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === type ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") +
      "</select></label></div>" +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<label class="cc-check"><input type="checkbox" name="consent"> <span>I agree to be contacted about this enquiry by phone, text or email. See our <a href="https://404stays.com/privacy/">privacy policy</a>.</span></label>' +
      '<p class="cc-err" role="alert" hidden></p>' +
      '<button type="submit" class="cc-send">Send to the team</button>';
    var err = f.querySelector(".cc-err");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = new URLSearchParams(location.search);
      var d = {
        name: f.name.value, email: f.email.value, phone: f.phone.value,
        start: f.start.value, end: f.end.value, occupants: f.occupants.value,
        enquiryType: f.enquiryType.value, website: f.website.value, consent: f.consent.checked,
        property: s.home || "", requirements: "Sent from the website chat.\n\n" + transcript(),
        page: location.pathname + " (chat)", utm_source: q.get("utm_source") || "", utm_medium: q.get("utm_medium") || "",
        utm_campaign: q.get("utm_campaign") || "", referrer: document.referrer || ""
      };
      var btn = f.querySelector(".cc-send");
      btn.disabled = true; btn.textContent = "Sending...";
      err.hidden = true;
      fetch(API + "/api/enquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok && j.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j && res.j.error || "Something went wrong.");
          state.sent = true; save();
          track("generate_lead", { form: "chat", type: d.enquiryType });
          f.remove();
          bubble("bot", "Thanks " + d.name.split(" ")[0] + ", the team has your details and will be in touch shortly. If it's urgent, call or text " + PHONE + ".");
        })
        .catch(function (x) {
          err.textContent = x.message || "We couldn't send that. Please call or text " + PHONE + ".";
          err.hidden = false; btn.disabled = false; btn.textContent = "Send to the team";
        });
    });
    log.appendChild(f);
    scroll();
  }

  /* ---------- talking to the concierge ---------- */
  function send(text, wantForm) {
    text = String(text || "").trim();
    if (!text || state.busy) return;
    state.busy = true;
    state.messages.push({ role: "user", content: text.slice(0, 800) });
    save();
    chips.hidden = true;
    bubble("user", text);
    var typing = el("div", "cc-msg cc-bot cc-typing");
    typing.innerHTML = "<span></span><span></span><span></span>";
    log.appendChild(typing); scroll();
    if (state.messages.filter(function (m) { return m.role === "user"; }).length === 1) track("chat_start", { page: location.pathname });
    fetch(API + "/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page: location.pathname, messages: state.messages.map(function (m) { return { role: m.role, content: m.content }; }) })
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var reply = j && j.reply ? j.reply : "Sorry, I can't answer right now. Call or text " + PHONE + ", or send your details below.";
        var links = j && j.links || [];
        state.messages.push({ role: "assistant", content: reply, links: links });
        save();
        typing.remove();
        bubble("bot", reply, links);
        if ((j && j.enquiry) || wantForm) showForm();
      })
      .catch(function () {
        typing.remove();
        bubble("bot", "Sorry, something went wrong. Call or text " + PHONE + ", or send your details below.");
        showForm();
      })
      .then(function () { state.busy = false; });
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); var t = input.value; input.value = ""; input.style.height = ""; send(t); });
  input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit")); } });
  input.addEventListener("input", function () { input.style.height = ""; input.style.height = Math.min(input.scrollHeight, 120) + "px"; });

  function open() {
    state.open = true; panel.hidden = false; launch.hidden = true; tease.hidden = true;
    document.documentElement.classList.add("cc-on");
    if (!log.children.length) renderAll();
    if (window.matchMedia("(min-width: 641px)").matches) input.focus();
    scroll();
  }
  function close() { state.open = false; panel.hidden = true; launch.hidden = false; document.documentElement.classList.remove("cc-on"); launch.focus(); }
  launch.addEventListener("click", open);
  tease.addEventListener("click", open);
  panel.querySelector(".cc-close").addEventListener("click", close);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && state.open) close(); });

  function mount() {
    document.body.appendChild(tease);
    document.body.appendChild(launch);
    document.body.appendChild(panel);
    if (state.messages.length) renderAll();
    if (!state.teased && !state.messages.length) {
      setTimeout(function () { if (!state.open) { tease.hidden = false; state.teased = true; save(); setTimeout(function () { tease.hidden = true; }, 9000); } }, 20000);
    }
    if (/[?&]chat=1\b/.test(location.search)) open();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
