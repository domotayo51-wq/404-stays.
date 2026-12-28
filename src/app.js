/* 404 Stays front end: live availability, pricing, booking hand-off,
   gallery, enquiry forms and consent-gated analytics. No dependencies. */
(function () {
  "use strict";
  var S = window.SITE || {};
  var HOMES = S.homes || {};
  var MIN = S.minNights || 5;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- dates ---------- */
  function todayET() {
    try {
      var p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      if (/^\d{4}-\d{2}-\d{2}$/.test(p)) return p;
    } catch (e) {}
    return new Date().toISOString().slice(0, 10);
  }
  function addDays(iso, n) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function nightsBetween(a, b) { var out = [], d = new Date(a + "T00:00:00Z"), e = new Date(b + "T00:00:00Z"); while (d < e) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); } return out; }
  function isISO(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || ""); }
  function fmtDate(iso) { var d = new Date(iso + "T12:00:00Z"); return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); }
  function money(n) { var v = Math.round(Number(n) * 100) / 100; return "$" + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  var TODAY = todayET();

  /* ---------- saved search (carried between pages) ---------- */
  function readSearch() {
    var q = new URLSearchParams(location.search), s = {};
    try { s = JSON.parse(sessionStorage.getItem("stay") || "{}"); } catch (e) {}
    var ci = q.get("checkIn") || s.checkIn, co = q.get("checkOut") || s.checkOut, g = q.get("guests") || s.guests;
    if (!isISO(ci) || !isISO(co) || ci < TODAY || co <= ci) { ci = ""; co = ""; }
    return { checkIn: ci, checkOut: co, guests: Number(g) || 2, area: q.get("area") || s.area || "" };
  }
  function saveSearch(s) { try { sessionStorage.setItem("stay", JSON.stringify(s)); } catch (e) {} }
  function carryLinks(s) {
    $$("a[data-carry]").forEach(function (a) {
      var u = new URL(a.getAttribute("href"), location.href);
      ["checkIn", "checkOut", "guests"].forEach(function (k) { if (s[k]) u.searchParams.set(k, s[k]); else u.searchParams.delete(k); });
      a.setAttribute("href", u.pathname + u.search + u.hash);
    });
  }

  /* ---------- booking engine (public, read-only) ---------- */
  var E = S.engine || {};
  function api(path) {
    return fetch(E.supabaseUrl + "/rest/v1/" + path, { headers: { apikey: E.publishableKey, Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }
  var cache = {};
  function loadLive(ids, checkIn, checkOut) {
    var list = "(" + ids.join(",") + ")";
    var key = list + checkIn + checkOut;
    if (cache[key]) return cache[key];
    var p = Promise.all([
      api("properties?select=id,nightly_rate_gbp,weekend_rate_gbp,cleaning_fee_gbp,max_guests,sleeps,weekly_discount_percent,monthly_discount_percent,instant_book_enabled&status=eq.live&id=in." + list),
      checkIn ? api("blocked_dates?select=property_id,date&property_id=in." + list + "&date=gte." + checkIn + "&date=lt." + checkOut) : Promise.resolve([]),
      checkIn ? api("property_price_overrides?select=property_id,start_date,end_date,nightly_price&property_id=in." + list + "&end_date=gte." + checkIn + "&start_date=lt." + checkOut) : Promise.resolve([]),
      api("site_settings?select=direct_booking_discount_percent&id=eq.1").catch(function () { return []; })
    ]).then(function (r) {
      var byId = {};
      r[0].forEach(function (p) { byId[p.id] = { p: p, blocked: {}, overrides: [] }; });
      r[1].forEach(function (b) { if (byId[b.property_id]) byId[b.property_id].blocked[b.date] = 1; });
      r[2].forEach(function (o) { if (byId[o.property_id]) byId[o.property_id].overrides.push(o); });
      var direct = r[3][0] ? Number(r[3][0].direct_booking_discount_percent) : (S.directDiscountPercent || 0);
      return { byId: byId, direct: direct };
    });
    cache[key] = p;
    p.catch(function () { delete cache[key]; });
    return p;
  }

  /* Mirrors the booking engine's quote so the price shown here matches checkout. */
  function quote(p, overrides, checkIn, checkOut, guests, directPct) {
    var nights = nightsBetween(checkIn, checkOut);
    if (!p.nightly_rate_gbp) return { error: "Request-only home. Send us an enquiry." };
    if (nights.length < MIN) return { error: "Minimum stay is " + MIN + " nights." };
    var maxG = p.max_guests || p.sleeps;
    if (guests > maxG) return { error: "This home sleeps up to " + maxG + "." };
    var nightly = 0;
    nights.forEach(function (d) {
      var o = overrides.filter(function (x) { return d >= x.start_date && d <= x.end_date; })[0];
      if (o) { nightly += Number(o.nightly_price); return; }
      var dow = new Date(d + "T00:00:00Z").getUTCDay();
      nightly += Number((dow === 5 || dow === 6) && p.weekend_rate_gbp ? p.weekend_rate_gbp : p.nightly_rate_gbp);
    });
    nightly = Math.round(nightly * 100) / 100;
    var pct = nights.length >= 28 ? p.monthly_discount_percent : nights.length >= 7 ? p.weekly_discount_percent : 0;
    var longDisc = Math.round(nightly * pct) / 100;
    var after = nightly - longDisc;
    var directDisc = Math.round(after * directPct) / 100;
    var clean = Number(p.cleaning_fee_gbp || 0);
    var total = Math.round((after - directDisc + clean) * 100) / 100;
    var due = addDays(checkIn, -14), full = due <= TODAY;
    var deposit = full ? total : Math.round(total * 50) / 100;
    return { nights: nights.length, nightly: nightly, longDisc: longDisc, longPct: pct, directDisc: directDisc, directPct: directPct, clean: clean, total: total, deposit: deposit, balance: Math.round((total - deposit) * 100) / 100, due: full ? null : due };
  }
  function isFree(live, checkIn, checkOut) { return !nightsBetween(checkIn, checkOut).some(function (d) { return live.blocked[d]; }); }

  function bookUrl(slug, s) {
    var h = HOMES[slug];
    var u = new URL(h.bookingSite.replace(/\/$/, "") + (s.checkIn ? "/book" : "/"));
    if (s.checkIn) { u.searchParams.set("checkIn", s.checkIn); u.searchParams.set("checkOut", s.checkOut); u.searchParams.set("guests", String(s.guests)); }
    var here = new URLSearchParams(location.search);
    u.searchParams.set("utm_source", here.get("utm_source") || "404stays.com");
    u.searchParams.set("utm_medium", here.get("utm_medium") || "referral");
    u.searchParams.set("utm_campaign", here.get("utm_campaign") || "direct_site");
    return u.toString();
  }

  /* ---------- date inputs ---------- */
  function wireDates(form) {
    var ci = form.elements.checkIn, co = form.elements.checkOut;
    if (!ci || !co) return;
    ci.min = TODAY; co.min = addDays(TODAY, MIN);
    ci.addEventListener("change", function () {
      if (!ci.value) return;
      co.min = addDays(ci.value, MIN);
      if (!co.value || co.value < co.min) co.value = co.min;
    });
  }
  function validStay(s) {
    if (!s.checkIn || !s.checkOut) return "Choose your check-in and check-out dates.";
    if (s.checkIn < TODAY) return "Check-in can't be in the past.";
    if (nightsBetween(s.checkIn, s.checkOut).length < MIN) return "Minimum stay is " + MIN + " nights.";
    return "";
  }

  /* ---------- homepage search ---------- */
  function initSearch() {
    var form = $("[data-search]");
    if (!form) return;
    wireDates(form);
    var s = readSearch();
    if (s.checkIn) { form.elements.checkIn.value = s.checkIn; form.elements.checkOut.value = s.checkOut; }
    if (s.guests && form.elements.guests.querySelector('option[value="' + s.guests + '"]')) form.elements.guests.value = String(s.guests);
    if (s.area) form.elements.area.value = s.area;
    var msg = $("[data-search-msg]", form), results = $("[data-results]"), empty = $("[data-empty]");
    var defaultMsg = msg.textContent, defaultResults = results ? results.textContent : "";

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = { checkIn: form.elements.checkIn.value, checkOut: form.elements.checkOut.value, guests: Number(form.elements.guests.value), area: form.elements.area.value };
      var err = validStay(q);
      msg.classList.toggle("err", !!err);
      if (err) { msg.textContent = err; return; }
      msg.textContent = "Checking live availability…";
      saveSearch(q);
      carryLinks(q);
      runSearch(q).then(function () { msg.textContent = defaultMsg; });
      track("search", { search_term: q.area || "All Atlanta", start_date: q.checkIn, end_date: q.checkOut, number_of_guests: q.guests });
      var target = $("#stays"); if (target) target.scrollIntoView({ behavior: "smooth" });
    });

    function runSearch(q) {
      var cards = $$("[data-cards] [data-home]");
      var ids = cards.map(function (c) { return HOMES[c.dataset.home].propertyId; });
      return loadLive(ids, q.checkIn, q.checkOut).then(function (live) {
        var shown = 0, open = 0;
        cards.forEach(function (c) {
          var slug = c.dataset.home, h = HOMES[slug], L = live.byId[h.propertyId];
          var fits = (!q.area || c.dataset.area === q.area) && Number(c.dataset.sleeps) >= q.guests;
          c.hidden = !fits;
          if (!fits) return;
          shown++;
          var tag = $("[data-avail-tag]", c), price = $("[data-price]", c), qt = $("[data-quote]", c), btn = $("[data-book]", c);
          if (!L) return;
          var free = isFree(L, q.checkIn, q.checkOut), qq = quote(L.p, L.overrides, q.checkIn, q.checkOut, q.guests, live.direct);
          tag.hidden = false;
          if (free && !qq.error) {
            open++;
            c.classList.remove("unavailable");
            tag.textContent = "Available"; tag.className = "card-tag ok";
            price.innerHTML = "<strong>" + money(qq.total) + "</strong> total";
            qt.textContent = qq.nights + " nights · " + fmtDate(q.checkIn) + " to " + fmtDate(q.checkOut) + " · incl. cleaning and discounts";
            btn.textContent = "Reserve"; btn.href = bookUrl(slug, q); btn.dataset.value = qq.total;
            btn.removeAttribute("aria-disabled");
          } else {
            c.classList.add("unavailable");
            tag.textContent = qq.error && free ? "Not for these dates" : "Booked for your dates"; tag.className = "card-tag";
            price.innerHTML = "From <strong>" + money(L.p.nightly_rate_gbp) + "</strong> / night";
            qt.textContent = qq.error && free ? qq.error : "Try other dates, or view the calendar for this home.";
            btn.textContent = "Other dates"; btn.href = "/stays/" + slug + "/#book"; delete btn.dataset.value;
          }
        });
        if (empty) empty.hidden = open > 0;
        if (results) results.textContent = open ? open + (open === 1 ? " home is" : " homes are") + " available " + fmtDate(q.checkIn) + " to " + fmtDate(q.checkOut) + " for " + q.guests + (q.guests === 1 ? " guest." : " guests.") : (shown ? "No homes are free for those exact dates." : "No homes fit that group and area.");
      }).catch(function () {
        // Engine unreachable: still filter, and let checkout confirm availability.
        $$("[data-cards] [data-home]").forEach(function (c) {
          c.hidden = !((!q.area || c.dataset.area === q.area) && Number(c.dataset.sleeps) >= q.guests);
          var btn = $("[data-book]", c); btn.textContent = "Check & reserve"; btn.href = bookUrl(c.dataset.home, q);
        });
        if (results) results.textContent = "Live availability is confirmed at checkout.";
      });
    }
    $$("[data-book]").forEach(function (a) { a.href = bookUrl(a.dataset.book, {}); });
    if (s.checkIn) { carryLinks(s); runSearch(s); }
    else if (results) results.textContent = defaultResults;
  }

  /* ---------- property booking box ---------- */
  function initBookBox() {
    var box = $("[data-book-box]");
    if (!box) return;
    var slug = box.dataset.bookBox, h = HOMES[slug], form = $("[data-book-form]", box), qb = $("[data-quote-box]", box), btn = $("[data-book-btn]", box);
    var sticky = $("[data-sticky]"), sPrice = $("[data-sticky-price]"), sDates = $("[data-sticky-dates]"), sBtn = $("[data-sticky-btn]");
    wireDates(form);
    var s = readSearch();
    if (s.checkIn) { form.elements.checkIn.value = s.checkIn; form.elements.checkOut.value = s.checkOut; }
    var gSel = form.elements.guests;
    if (gSel.querySelector('option[value="' + s.guests + '"]')) gSel.value = String(s.guests);
    var current = null, seq = 0;

    function state() { return { checkIn: form.elements.checkIn.value, checkOut: form.elements.checkOut.value, guests: Number(gSel.value) }; }
    function show(html) { qb.hidden = false; qb.innerHTML = html; }
    function refresh() {
      var q = state(), err = validStay(q), my = ++seq;
      current = null;
      if (!q.checkIn && !q.checkOut) { qb.hidden = true; btn.textContent = "Check availability"; return; }
      if (err) { show('<p class="msg err">' + err + "</p>"); btn.textContent = "Check availability"; return; }
      show('<p class="msg">Checking live availability…</p>');
      saveSearch(Object.assign(readSearch(), q));
      loadLive([h.propertyId], q.checkIn, q.checkOut).then(function (live) {
        if (my !== seq) return;
        var L = live.byId[h.propertyId];
        if (!L) throw new Error("missing");
        if (!isFree(L, q.checkIn, q.checkOut)) {
          show('<p class="msg err">Sorry, ' + fmtDate(q.checkIn) + " to " + fmtDate(q.checkOut) + ' is not available. Please try other dates, or <a href="#enquire">ask us about alternatives</a>.</p>');
          btn.textContent = "Check availability"; return;
        }
        var x = quote(L.p, L.overrides, q.checkIn, q.checkOut, q.guests, live.direct);
        if (x.error) { show('<p class="msg err">' + x.error + "</p>"); return; }
        current = { q: q, x: x };
        var rows = [
          [x.nights + " nights", money(x.nightly)],
          x.longDisc ? ["Long-stay discount (" + x.longPct + "%)", "−" + money(x.longDisc), "disc"] : null,
          x.directDisc ? ["Direct booking discount (" + x.directPct + "%)", "−" + money(x.directDisc), "disc"] : null,
          x.clean ? ["Cleaning fee", money(x.clean)] : null
        ].filter(Boolean);
        show("<dl>" + rows.map(function (r) { return '<div class="' + (r[2] || "") + '"><dt>' + r[0] + "</dt><dd>" + r[1] + "</dd></div>"; }).join("") +
          '<div class="total"><dt>Total</dt><dd>' + money(x.total) + "</dd></div></dl>" +
          '<p class="small muted" style="margin:8px 0 0">' + (x.due ? "Due today " + money(x.deposit) + ", balance " + money(x.balance) + " on " + fmtDate(x.due) + "." : "Paid in full today.") + "</p>");
        btn.textContent = "Reserve · " + money(x.total);
        if (sPrice) { sPrice.textContent = money(x.total); sDates.textContent = fmtDate(q.checkIn) + " to " + fmtDate(q.checkOut) + " total"; sBtn.textContent = "Reserve"; sBtn.href = bookUrl(slug, q); sBtn.dataset.value = x.total; }
      }).catch(function () {
        if (my !== seq) return;
        current = { q: q, x: null };
        show('<p class="msg">Live pricing is unavailable right now. Continue to checkout to see your exact total before paying.</p>');
        btn.textContent = "Continue to checkout";
      });
    }
    ["change", "input"].forEach(function (ev) { form.addEventListener(ev, function (e) { if (e.target.name) refresh(); }); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!current) { refresh(); var f = form.elements.checkIn; if (!f.value) f.focus(); return; }
      var url = bookUrl(slug, current.q);
      track("begin_checkout", { currency: "USD", value: current.x ? current.x.total : undefined, items: [{ item_id: slug, item_name: box.closest("main").querySelector("h1").textContent }] });
      setTimeout(function () { location.href = url; }, 150);
    });
    refresh();

    if (sticky && "IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { sticky.classList.toggle("show", !en[0].isIntersecting && en[0].boundingClientRect.top < 0); }).observe(box);
      sBtn.addEventListener("click", function (e) {
        if (sBtn.getAttribute("href").charAt(0) === "#") { e.preventDefault(); box.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(function () { form.elements.checkIn.focus(); }, 500); }
        else track("begin_checkout", { currency: "USD", value: Number(sBtn.dataset.value) || undefined, items: [{ item_id: slug }] });
      });
    }
  }

  /* ---------- gallery lightbox ---------- */
  function initGallery() {
    var g = $("[data-gallery]"), tpl = $("template[data-photos]");
    if (!g || !tpl) return;
    var list = JSON.parse(tpl.innerHTML), i = 0, dlg, im, count, lastFocus;
    function build() {
      dlg = document.createElement("dialog");
      dlg.className = "lightbox"; dlg.setAttribute("aria-label", "Photo gallery");
      dlg.innerHTML = '<button class="lb-btn lb-close" type="button" aria-label="Close">✕</button><button class="lb-btn lb-prev" type="button" aria-label="Previous photo">‹</button><img alt=""><button class="lb-btn lb-next" type="button" aria-label="Next photo">›</button><p class="lb-count" aria-live="polite"></p>';
      document.body.appendChild(dlg);
      im = $("img", dlg); count = $(".lb-count", dlg);
      $(".lb-close", dlg).onclick = close; $(".lb-prev", dlg).onclick = function () { go(-1); }; $(".lb-next", dlg).onclick = function () { go(1); };
      dlg.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); });
      dlg.addEventListener("close", function () { document.body.style.overflow = ""; if (lastFocus) lastFocus.focus(); });
      dlg.addEventListener("click", function (e) { if (e.target === dlg) close(); });
      var x0 = null;
      dlg.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      dlg.addEventListener("touchend", function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); x0 = null; });
    }
    function render() {
      var p = list[i]; im.src = p.src; im.alt = p.alt; count.textContent = (i + 1) + " / " + list.length;
      [list[(i + 1) % list.length], list[(i - 1 + list.length) % list.length]].forEach(function (n) { var pre = new Image(); pre.src = n.src; });
    }
    function go(d) { i = (i + d + list.length) % list.length; render(); }
    function open(n) { if (!dlg) build(); lastFocus = document.activeElement; i = n; render(); document.body.style.overflow = "hidden"; if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); }
    function close() { if (dlg.close) dlg.close(); else { dlg.removeAttribute("open"); document.body.style.overflow = ""; } }
    $$("[data-open]", g).forEach(function (b) { b.addEventListener("click", function () { open(Number(b.dataset.open)); }); });
  }

  /* ---------- enquiry forms ---------- */
  function initEnquiry() {
    $$("[data-enquiry]").forEach(function (form) {
      var start = form.elements.start, end = form.elements.end, msg = $("[data-form-msg]", form);
      start.min = TODAY; end.min = TODAY;
      start.addEventListener("change", function () { end.min = start.value || TODAY; if (end.value && end.value < end.min) end.value = ""; });
      var s = readSearch();
      if (s.checkIn) { start.value = s.checkIn; end.value = s.checkOut; form.elements.occupants.value = s.guests; }
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        msg.className = "form-msg";
        if (!form.checkValidity()) { form.reportValidity(); msg.classList.add("err"); msg.textContent = "Please complete the required fields."; return; }
        var data = {};
        Array.prototype.forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.type === "checkbox" ? el.checked : el.value; });
        var q = new URLSearchParams(location.search);
        data.page = location.pathname; data.utm_source = q.get("utm_source") || ""; data.utm_medium = q.get("utm_medium") || ""; data.utm_campaign = q.get("utm_campaign") || ""; data.referrer = document.referrer || "";
        var btn = $("button[type=submit]", form); btn.disabled = true; msg.textContent = "Sending…";
        fetch("/api/enquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) throw new Error(j.error || "failed"); return j; }); })
          .then(function () {
            msg.classList.add("ok");
            msg.textContent = "Thank you, " + data.name.split(" ")[0] + ". Your enquiry has reached our reservations team and we will reply shortly.";
            form.reset(); btn.disabled = false;
            track("generate_lead", { form: data.enquiryType, page: location.pathname });
          })
          .catch(function (err) {
            btn.disabled = false; msg.classList.add("err");
            var body = encodeURIComponent("Name: " + data.name + (data.company ? "\nCompany: " + data.company : "") + "\nPhone: " + data.phone + "\nDates: " + data.start + " to " + data.end + "\nOccupants: " + data.occupants + (data.location ? "\nLocation: " + data.location : "") + (data.hospital ? "\nHospital: " + data.hospital : "") + (data.budget ? "\nBudget: " + data.budget : "") + "\n\n" + data.requirements);
            msg.innerHTML = (err && err.message && err.message !== "failed" ? err.message + " " : "We couldn't send that just now. ") + 'Please <a href="mailto:hello@404stays.com?subject=Accommodation%20enquiry&body=' + body + '">email us</a> or call (404) 224-9254.';
          });
      });
    });
  }

  /* ---------- healthcare page: hospital finder ---------- */
  function initHealthcare() {
    var form = $("[data-hc-form]"), finder = $("[data-hc-finder]"), grid = $("[data-hc-homes]");
    if (!form || !finder || !grid) return;
    var cards = $$("[data-hc-home]", grid), title = $("[data-hc-title]"), status = $("[data-hc-status]"), all = $("[data-hc-all]"), picked = $("[data-hc-picked]");
    var start = {}, seq = 0;
    cards.forEach(function (c) { start[c.dataset.hcHome] = { tag: $("[data-hc-drive]", c).textContent, price: $("[data-hc-price]", c).textContent, per: $("[data-hc-per]", c).textContent, note: $("[data-hc-note]", c).textContent }; });
    var title0 = title.textContent, status0 = status.textContent;
    finder.elements.start.min = TODAY;

    function setEnd() { var s = form.elements.start.value; form.elements.end.value = s ? addDays(s, Number(form.elements.weeks.value) * 7) : ""; }
    form.elements.start.addEventListener("change", setEnd); form.elements.weeks.addEventListener("change", setEnd);
    form.addEventListener("submit", setEnd, true);
    form.addEventListener("reset", function () { form.elements.property.value = ""; picked.hidden = true; });
    if (form.elements.start.value) setEnd();

    function who(kind) {
      var ag = kind === "agency";
      $$("[data-hc-who]", form).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.hcWho === kind)); });
      $$("[data-hc-agency]", form).forEach(function (f) { f.hidden = !ag; });
      form.elements.company.required = ag; if (!ag) { form.elements.company.value = ""; form.elements.occupants.value = 1; }
      form.elements.enquiryType.value = ag ? "corporate" : "stay";
      form.elements.segment.value = ag ? "Healthcare staffing agency or hospital" : "Healthcare professional";
    }
    $$("[data-hc-who]", form).forEach(function (b) { b.addEventListener("click", function () { who(b.dataset.hcWho); }); });
    var cta = $("[data-hc-agency-cta]"); if (cta) cta.addEventListener("click", function () { who("agency"); });
    $$("[data-hc-ask]").forEach(function (b) {
      b.addEventListener("click", function () { form.elements.property.value = b.dataset.hcAsk; picked.hidden = false; picked.textContent = "You're asking about " + b.dataset.hcAsk + "."; });
    });

    function show(hospital) {
      var n = 0;
      cards.forEach(function (c) {
        var d = JSON.parse(c.dataset.drives), m = d[hospital], tag = $("[data-hc-drive]", c);
        c.hidden = !!hospital && m == null;
        c.classList.remove("reveal");
        if (!c.hidden) n++;
        tag.textContent = m != null ? m + " min to your hospital" : start[c.dataset.hcHome].tag;
      });
      cards.slice().sort(function (a, b) { return (JSON.parse(a.dataset.drives)[hospital] || 99) - (JSON.parse(b.dataset.drives)[hospital] || 99); }).forEach(function (c) { if (hospital) grid.appendChild(c); });
      title.textContent = hospital ? "Homes near " + hospital + "." : title0;
      all.hidden = !hospital || n === cards.length;
    }
    function price() {
      var s = finder.elements.start.value, w = Number(finder.elements.weeks.value), my = ++seq;
      function put(c, p, per, note, cls) { $("[data-hc-price]", c).textContent = p; $("[data-hc-per]", c).textContent = per; var e = $("[data-hc-note]", c); e.textContent = note; e.classList.remove("ok", "warn"); if (cls) e.classList.add(cls); }
      function back() { cards.forEach(function (c) { var o = start[c.dataset.hcHome]; put(c, o.price, o.per, o.note); }); status.textContent = status0; }
      if (!s || s < TODAY) { back(); return; }
      var end = addDays(s, w * 7), ids = cards.map(function (c) { return HOMES[c.dataset.hcHome].propertyId; });
      saveSearch(Object.assign(readSearch(), { checkIn: s, checkOut: end }));
      status.textContent = "Checking live availability…";
      loadLive(ids, s, end).then(function (live) {
        if (my !== seq) return;
        cards.forEach(function (c) {
          var L = live.byId[HOMES[c.dataset.hcHome].propertyId], o = start[c.dataset.hcHome];
          if (!L) { put(c, o.price, o.per, "Ask us about these dates"); return; }
          var x = quote(L.p, L.overrides, s, end, 1, live.direct);
          if (x.error) { put(c, o.price, o.per, "Ask us about these dates"); return; }
          var month = money(Math.round(x.total / x.nights * 30));
          if (isFree(L, s, end)) put(c, month, "for each 30 nights", "Available for your dates · " + money(Math.round(x.total)) + " in total", "ok");
          else put(c, month, "for each 30 nights", "Booked for part of your dates. Ask us what we can do.", "warn");
        });
        status.textContent = "Live for " + fmtDate(s) + " to " + fmtDate(end) + ", including cleaning and discounts.";
      }).catch(function () { if (my === seq) { back(); status.textContent = "Live availability is not loading right now. Send your dates and we will check for you."; } });
    }
    function go(hospital, target) {
      var other = hospital === "other";
      form.elements.hospital.value = other ? "Another hospital" : hospital;
      show(other ? "" : hospital);
      document.getElementById(target).scrollIntoView({ block: "start" });
      track("search", { hospital: hospital || "not chosen", page: location.pathname });
    }
    finder.addEventListener("submit", function (e) {
      e.preventDefault();
      form.elements.start.value = finder.elements.start.value; form.elements.weeks.value = finder.elements.weeks.value; setEnd();
      price(); go(finder.elements.hospital.value, finder.elements.hospital.value === "other" ? "request" : "homes");
    });
    $$("[data-hc-hospital]").forEach(function (b) { b.addEventListener("click", function () { finder.elements.hospital.value = b.dataset.hcHospital; go(b.dataset.hcHospital, "homes"); }); });
    $("button", all).addEventListener("click", function () { finder.elements.hospital.value = ""; show(""); });

    var bar = $("[data-hc-sticky]"), pastHero = false, atForm = false;
    if (bar && "IntersectionObserver" in window) {
      var upd = function () { bar.classList.toggle("show", pastHero && !atForm); };
      new IntersectionObserver(function (en) { pastHero = !en[0].isIntersecting && en[0].boundingClientRect.top < 0; document.body.classList.toggle("hc-top", en[0].isIntersecting); upd(); }).observe(finder);
      new IntersectionObserver(function (en) { atForm = en[0].isIntersecting; upd(); }).observe(form);
    }
  }

  /* ---------- menu ---------- */
  function initMenu() {
    var b = $("[data-menu]"), nav = $("#main-nav");
    if (!b || !nav) return;
    b.addEventListener("click", function () { var o = nav.classList.toggle("open"); b.setAttribute("aria-expanded", String(o)); });
    $$("a", nav).forEach(function (a) { a.addEventListener("click", function () { nav.classList.remove("open"); b.setAttribute("aria-expanded", "false"); }); });
  }

  /* ---------- consent + analytics (GA4, Google Ads, Meta) ---------- */
  var A = S.analytics || {}, consent = null, loaded = false;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  function hasTags() { return !!(A.ga4 || A.googleAdsId || A.metaPixel); }
  function loadTags() {
    if (loaded || consent !== "granted" || !hasTags()) return;
    loaded = true;
    var gid = A.ga4 || A.googleAdsId;
    if (gid) {
      var s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + gid; document.head.appendChild(s);
      gtag("js", new Date());
      gtag("consent", "update", { ad_storage: "granted", analytics_storage: "granted", ad_user_data: "granted", ad_personalization: "granted" });
      if (A.ga4) gtag("config", A.ga4);
      if (A.googleAdsId) gtag("config", A.googleAdsId);
    }
    if (A.metaPixel) {
      /* eslint-disable */
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
      /* eslint-enable */
      window.fbq("init", A.metaPixel); window.fbq("track", "PageView");
    }
  }
  function track(name, params) {
    window.dataLayer.push(Object.assign({ event: name }, params || {}));
    if (!loaded) return;
    try { gtag("event", name, params || {}); } catch (e) {}
    if (window.fbq) {
      var map = { search: "Search", begin_checkout: "InitiateCheckout", generate_lead: "Lead" };
      if (map[name]) window.fbq("track", map[name], params && params.value ? { value: params.value, currency: "USD" } : {});
    }
  }
  window.track404 = track;
  function initConsent() {
    gtag("consent", "default", { ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    try { consent = localStorage.getItem("consent"); } catch (e) {}
    var bar = $("[data-consent]");
    function set(v) { consent = v; try { localStorage.setItem("consent", v); } catch (e) {} bar.hidden = true; loadTags(); }
    if (bar) {
      if (!consent && hasTags()) bar.hidden = false;
      $("[data-consent-accept]", bar).addEventListener("click", function () { set("granted"); });
      $("[data-consent-decline]", bar).addEventListener("click", function () { set("denied"); });
    }
    $$("[data-consent-open]").forEach(function (b) { b.addEventListener("click", function () { if (bar) bar.hidden = false; }); });
    loadTags();
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-book]");
      if (a && a.dataset.value) track("begin_checkout", { currency: "USD", value: Number(a.dataset.value), items: [{ item_id: a.dataset.book }] });
    });
  }


  /* ---------- virtual tour (full screen, room by room) ---------- */
  function initTour() {
    var tpl = $("template[data-tour]");
    if (!tpl) return;
    var chapters = JSON.parse(tpl.innerHTML), name = tpl.dataset.name || "";
    if (!chapters.length) return;
    var flat = [];
    chapters.forEach(function (c, ci) { c.photos.forEach(function (p, pi) { flat.push({ c: ci, p: pi, src: p.src, small: p.small }); }); });
    var el, layers, cur = 0, front = 0, timer = null, playing = true, lastFocus, DWELL = 5200;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function build() {
      el = document.createElement("div");
      el.className = "tour"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Virtual tour of " + name); el.tabIndex = -1;
      el.innerHTML =
        '<div class="tour-top"><div><p class="eyebrow">Virtual tour</p><p class="tour-title">' + name + '</p></div>' +
        '<div class="tour-top-actions"><a class="btn btn-sm" href="#book" data-tour-reserve>Check dates</a><button type="button" class="tour-x" aria-label="Close tour">✕</button></div></div>' +
        '<div class="tour-body">' +
        '<ol class="tour-rail">' + chapters.map(function (c, i) { return '<li><button type="button" data-ch="' + i + '"><span class="tr-n">' + String(i + 1).padStart(2, "0") + '</span><span class="tr-name">' + c.room + '</span></button></li>'; }).join("") + '</ol>' +
        '<div class="tour-stage"><div class="tour-layer"><img alt=""></div><div class="tour-layer"><img alt=""></div>' +
        '<button type="button" class="tour-nav tour-prev" aria-label="Previous view">‹</button><button type="button" class="tour-nav tour-next" aria-label="Next view">›</button></div>' +
        '</div>' +
        '<div class="tour-foot"><div class="tour-bars"></div><div class="tour-cap" aria-live="polite"><p class="tour-room"></p><p class="tour-text"></p></div>' +
        '<div class="tour-ctrl"><span class="tour-count"></span><button type="button" class="tour-play" aria-label="Pause tour">❚❚</button></div></div>';
      document.body.appendChild(el);
      layers = $$(".tour-layer", el);
      $(".tour-x", el).onclick = close;
      $(".tour-prev", el).onclick = function () { go(cur - 1, true); };
      $(".tour-next", el).onclick = function () { go(cur + 1, true); };
      $(".tour-play", el).onclick = function () { setPlay(!playing); };
      $("[data-tour-reserve]", el).onclick = function () { close(); };
      $$("[data-ch]", el).forEach(function (b) { b.onclick = function () { go(firstOf(Number(b.dataset.ch)), true); }; });
      el.addEventListener("keydown", function (e) {
        if (e.key === "Escape") close();
        else if (e.key === "ArrowRight") go(cur + 1, true);
        else if (e.key === "ArrowLeft") go(cur - 1, true);
        else if (e.key === " ") { e.preventDefault(); setPlay(!playing); }
        else if (e.key === "Tab") { var f = $$("button, a", el).filter(function (x) { return x.offsetParent; }); if (!f.length) return; var a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
      });
      var x0 = null;
      el.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      el.addEventListener("touchend", function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1), true); x0 = null; });
      document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else if (el.classList.contains("open") && playing) schedule(); });
    }
    function firstOf(ci) { for (var i = 0; i < flat.length; i++) if (flat[i].c === ci) return i; return 0; }
    function bars() {
      var ch = flat[cur].c, list = chapters[ch].photos;
      $(".tour-bars", el).innerHTML = list.map(function (_, i) { var st = i < flat[cur].p ? " done" : i === flat[cur].p ? " now" : ""; return '<span class="tb' + st + '"><i' + (st === " now" && playing && !reduce ? ' style="animation-duration:' + DWELL + 'ms"' : "") + "></i></span>"; }).join("");
    }
    function render(user) {
      var f = flat[cur], c = chapters[f.c];
      var next = layers[1 - front], img = $("img", next);
      img.src = window.innerWidth < 700 ? f.small : f.src;
      img.alt = name + ", " + c.room;
      next.className = "tour-layer show" + (reduce ? "" : (cur % 2 ? " kb-a" : " kb-b"));
      layers[front].className = "tour-layer";
      front = 1 - front;
      $(".tour-room", el).textContent = c.room;
      $(".tour-text", el).textContent = c.caption;
      $(".tour-count", el).textContent = String(f.c + 1).padStart(2, "0") + " / " + String(chapters.length).padStart(2, "0");
      $$("[data-ch]", el).forEach(function (b) { var on = Number(b.dataset.ch) === f.c; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
      var active = $("[data-ch].on", el); if (active && active.scrollIntoView && user) active.scrollIntoView({ block: "nearest", inline: "center" });
      bars();
      var pre = flat[(cur + 1) % flat.length]; var im = new Image(); im.src = window.innerWidth < 700 ? pre.small : pre.src;
      if (playing) schedule();
    }
    function go(i, user) { cur = (i + flat.length) % flat.length; render(user); }
    function schedule() { stop(); timer = setTimeout(function () { go(cur + 1); }, DWELL); }
    function stop() { if (timer) clearTimeout(timer); timer = null; }
    function setPlay(v) { playing = v; var b = $(".tour-play", el); b.textContent = v ? "❚❚" : "▶"; b.setAttribute("aria-label", v ? "Pause tour" : "Play tour"); if (v) schedule(); else stop(); bars(); }
    function open(ci) {
      if (!el) build();
      lastFocus = document.activeElement;
      el.classList.add("open"); document.documentElement.classList.add("tour-on");
      playing = !reduce; setPlay(playing);
      go(firstOf(ci || 0), true);
      setTimeout(function () { el.focus(); }, 30);
      track("view_item", { item_id: $("[data-book-box]") ? $("[data-book-box]").dataset.bookBox : "", content_type: "virtual_tour" });
    }
    function close() { stop(); if (!el) return; el.classList.remove("open"); document.documentElement.classList.remove("tour-on"); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
    $$("[data-tour-open]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); open(Number(b.dataset.tourOpen)); }); });
    if (location.hash === "#tour") setTimeout(function () { open(0); }, 250);
  }

  /* ---------- homepage inline tour ---------- */
  function initInlineTour() {
    var box = $("[data-inline-tour]");
    if (!box) return;
    var slides = $$("[data-it-slide]", box), tabs = $$("[data-it-tab]", box), i = 0, t = null, user = false, seen = false;
    function show(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.classList.toggle("on", k === i); });
      tabs.forEach(function (b, k) { b.setAttribute("aria-selected", String(k === i)); if (k === i && user && b.scrollIntoView) b.scrollIntoView({ block: "nearest", inline: "center" }); });
    }
    function loop() { clearInterval(t); if (!user && seen) t = setInterval(function () { show(i + 1); }, 4500); }
    tabs.forEach(function (b, k) { b.addEventListener("click", function () { user = true; clearInterval(t); show(k); }); });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; if (seen) loop(); else clearInterval(t); }, { threshold: .35 }).observe(box);
  }

  /* ---------- quiet motion: reveal on scroll, header state ---------- */
  function initMotion() {
    var h = $("[data-header]");
    if (h) { var f = function () { h.classList.toggle("scrolled", window.scrollY > 10); }; f(); window.addEventListener("scroll", f, { passive: true }); }
    if (!("IntersectionObserver" in window) || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    var items = $$(".section-head, .card, .pillars > div, .quote, .chapter, .split-copy, .faq details, .p-facts, .inline-tour");
    var io = new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (x, k) { if (x.getBoundingClientRect().top > window.innerHeight) { x.classList.add("reveal"); x.style.transitionDelay = (k % 3) * 70 + "ms"; io.observe(x); } });
  }

  initMenu(); initConsent(); initSearch(); initBookBox(); initGallery(); initEnquiry(); initHealthcare(); initTour(); initInlineTour(); initMotion();
})();
