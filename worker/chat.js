// 404 Stays concierge chat. Runs on Cloudflare Workers AI (binding "AI" in
// wrangler.jsonc), so there is no extra subscription or API key. It answers
// questions from the same data the site is built from, checks live
// availability and prices in the booking engine, and hands guests to the
// booking page or to the enquiry form (which posts to /api/enquiry and on to
// the 404 CRM).
import site from "../data/site.json";
import homes from "../data/properties.json";
import audiences from "../data/audiences.json";

export const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const MAX_TURNS = 24;
const MAX_CHARS = 800;
const MIN = site.minNights || 5;
const E = site.engine;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/* ---------- dates and money (same rules as src/app.js) ---------- */
export function todayET(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
const isISO = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
export function addDays(iso, n) { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function nightsBetween(a, b) { const out = []; const d = new Date(a + "T00:00:00Z"), e = new Date(b + "T00:00:00Z"); while (d < e) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); } return out; }
const money = (n) => { const v = Math.round(Number(n) * 100) / 100; return "$" + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const dayName = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/* Mirrors the booking engine's quote so prices match checkout. */
export function quote(p, overrides, checkIn, checkOut, guests, directPct, today) {
  const nights = nightsBetween(checkIn, checkOut);
  if (!p.nightly_rate_gbp) return { error: "request-only home, send an enquiry" };
  if (nights.length < MIN) return { error: `minimum stay is ${MIN} nights` };
  const maxG = p.max_guests || p.sleeps;
  if (guests > maxG) return { error: `sleeps up to ${maxG}` };
  let nightly = 0;
  for (const d of nights) {
    const o = overrides.find((x) => d >= x.start_date && d <= x.end_date);
    if (o) { nightly += Number(o.nightly_price); continue; }
    const dow = new Date(d + "T00:00:00Z").getUTCDay();
    nightly += Number((dow === 5 || dow === 6) && p.weekend_rate_gbp ? p.weekend_rate_gbp : p.nightly_rate_gbp);
  }
  nightly = Math.round(nightly * 100) / 100;
  const pct = nights.length >= 28 ? p.monthly_discount_percent : nights.length >= 7 ? p.weekly_discount_percent : 0;
  const longDisc = Math.round(nightly * (pct || 0)) / 100;
  const after = nightly - longDisc;
  const directDisc = Math.round(after * directPct) / 100;
  const clean = Number(p.cleaning_fee_gbp || 0);
  const total = Math.round((after - directDisc + clean) * 100) / 100;
  const due = addDays(checkIn, -14), full = due <= today;
  const deposit = full ? total : Math.round(total * 50) / 100;
  return { nights: nights.length, total, deposit, due: full ? null : due, longPct: pct || 0, directPct, clean };
}

/* ---------- live data from the booking engine (public, read-only) ---------- */
async function api(path) {
  const r = await fetch(`${E.supabaseUrl}/rest/v1/${path}`, { headers: { apikey: E.publishableKey, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`engine ${r.status}`);
  return r.json();
}

export async function liveData(ids, checkIn, checkOut, get = api) {
  const list = `(${ids.join(",")})`;
  const [props, blocked, overrides, settings] = await Promise.all([
    get(`properties?select=id,nightly_rate_gbp,weekend_rate_gbp,cleaning_fee_gbp,max_guests,sleeps,weekly_discount_percent,monthly_discount_percent&status=eq.live&id=in.${list}`),
    get(`blocked_dates?select=property_id,date&property_id=in.${list}&date=gte.${checkIn}&date=lt.${checkOut}`),
    get(`property_price_overrides?select=property_id,start_date,end_date,nightly_price&property_id=in.${list}&end_date=gte.${checkIn}&start_date=lt.${checkOut}`),
    get("site_settings?select=direct_booking_discount_percent&id=eq.1").catch(() => []),
  ]);
  const byId = {};
  for (const p of props) byId[p.id] = { p, blocked: new Set(), overrides: [] };
  for (const b of blocked) byId[b.property_id]?.blocked.add(b.date);
  for (const o of overrides) byId[o.property_id]?.overrides.push(o);
  const direct = settings[0] ? Number(settings[0].direct_booking_discount_percent) : site.directDiscountPercent || 0;
  return { byId, direct };
}

export function bookUrl(h, checkIn, checkOut, guests) {
  const u = new URL(h.bookingSite.replace(/\/$/, "") + "/book");
  u.searchParams.set("checkIn", checkIn);
  u.searchParams.set("checkOut", checkOut);
  u.searchParams.set("guests", String(guests));
  u.searchParams.set("utm_source", "404stays.com");
  u.searchParams.set("utm_medium", "chat");
  u.searchParams.set("utm_campaign", "concierge");
  return u.toString();
}

/* The tool the model calls. Returns plain facts plus booking links. */
export async function checkAvailability(args, today, get = api) {
  const a = args && typeof args === "object" ? args : {};
  const checkIn = String(a.check_in || ""), checkOut = String(a.check_out || "");
  const guests = Math.max(1, Math.min(50, parseInt(a.guests, 10) || 2));
  if (!isISO(checkIn) || !isISO(checkOut)) return { ok: false, note: "Need check-in and check-out dates as YYYY-MM-DD. Ask the guest for their dates." };
  if (checkIn < today) return { ok: false, note: `Check-in ${checkIn} is in the past. Today is ${today}. Ask the guest to confirm the year or dates.` };
  if (checkOut <= checkIn) return { ok: false, note: "Check-out must be after check-in." };
  if (nightsBetween(checkIn, checkOut).length < MIN) return { ok: false, note: `Minimum stay is ${MIN} nights. Offer to extend the stay.` };
  const wanted = homes.filter((h) => !a.home || h.slug === a.home || h.name.toLowerCase() === String(a.home).toLowerCase());
  const list = wanted.length ? wanted : homes;
  let live;
  try {
    live = await liveData(list.map((h) => h.engine.propertyId), checkIn, checkOut, get);
  } catch (e) {
    return { ok: false, note: "Live availability is not reachable right now. Offer to send the details to the team, or the guest can use the date search on the page." };
  }
  const results = list.map((h) => {
    const L = live.byId[h.engine.propertyId];
    if (!L) return { home: h.name, available: false, reason: "not taking bookings right now" };
    const free = !nightsBetween(checkIn, checkOut).some((d) => L.blocked.has(d));
    if (!free) return { home: h.name, available: false, reason: "booked for some of these nights" };
    const q = quote(L.p, L.overrides, checkIn, checkOut, guests, live.direct, today);
    if (q.error) return { home: h.name, available: false, reason: q.error };
    return {
      home: h.name, slug: h.slug, available: true, nights: q.nights,
      total: money(q.total),
      includes: [q.longPct ? `${q.longPct}% ${q.nights >= 28 ? "monthly" : "weekly"} discount` : "", q.directPct ? `${q.directPct}% book-direct discount` : "", q.clean ? `${money(q.clean)} cleaning` : ""].filter(Boolean).join(", "),
      pay_now: q.due ? `${money(q.deposit)} now, balance due ${q.due}` : "paid in full at booking",
      book_link: bookUrl(h, checkIn, checkOut, guests),
    };
  });
  return { ok: true, check_in: dayName(checkIn), check_out: dayName(checkOut), guests, results };
}

/* ---------- prompt ---------- */
export function systemPrompt(today, page = "") {
  const homeText = homes.map((h) => [
    `### ${h.name} (slug: ${h.slug})`,
    `${h.type} in ${h.area}. ${h.bedrooms} bed, ${h.bathrooms} bath, sleeps ${h.sleeps}. From $${h.rate}/night (weekends $${h.weekendRate}), cleaning $${h.cleaningFee}. ${h.weeklyDiscount}% off 7+ nights, ${h.monthlyDiscount}% off 28+ nights. Check-in ${h.checkIn}, check-out ${h.checkOut}.`,
    h.summary,
    `Good for: ${(h.audiences || []).join(", ")}.`,
    `Amenities: ${(h.amenities || []).join(", ")}.`,
    `Nearby: ${(h.nearby || []).map(([p, t]) => `${p} (${t})`).join("; ")}.`,
    `FAQs: ${(h.faqs || []).map(([q, a]) => `${q} ${a}`).join(" ")}`,
    `Page: ${site.origin}/stays/${h.slug}/`,
  ].join("\n")).join("\n\n");
  const pages = audiences.map((a) => `${a.nav || a.h1 || a.slug}: ${site.origin}/${a.slug}/`).join("\n");
  return `You are the concierge for ${site.name}, a collection of furnished homes and apartments in ${site.city}. You chat with guests on 404stays.com. Today is ${dayName(today)} (${today}).${page ? ` The guest is on ${page}.` : ""}

Your job: answer questions, find the right home, check dates, and get the guest booked direct or send their details to the team.

How to write:
- Short, warm, plain American English. 1 to 3 short sentences per reply. No lists unless comparing homes. No emojis. No em dashes.
- Ask one question at a time. To check availability you need check-in, check-out and number of guests.
- Use only the facts below and tool results. If you don't know, say the team can confirm and offer to pass it on. Never invent amenities, prices, policies or availability.
- Never say a home is available or quote a price unless check_availability returned it in this conversation. When you share a result, give the home name, total and the book link exactly as returned.
- Dates: work out the full YYYY-MM-DD dates yourself (assume the next upcoming date if no year is given) and call check_availability. If you only know one home they want, pass its slug as home.
- Never mention margins, rent, landlords, owners, how the business works, advertising or ads. Never collect card details in chat; payment only happens on the secure booking page.
- Corporate, insurance, relocation, crews, groups, stays of a month or more, or needs our homes can't meet: tell them the team arranges these and can find homes across Atlanta, then invite them to send their details.
- When the guest wants a quote, wants a person, has a request you can't settle, or nothing suits, end your reply with the exact tag [ENQUIRY]. Don't add it when you have just shared available homes they can book. That opens a short form in the chat that goes straight to the team. Don't ask for their name, email or phone yourself.
- Phone or text: ${site.phone}. Email: ${site.email}.

Policies:
- Minimum stay ${MIN} nights. Booking direct saves ${site.directDiscountPercent}% versus the big booking sites.
- Payment: ${site.depositNote}
- Cancellation: ${site.cancellation}
- House rules: ${(site.houseRules || []).join(", ")}.

Homes:
${homeText}

Other pages:
${pages}
Booking policies: ${site.origin}/booking-policies/
Contact: ${site.origin}/contact/`;
}

export const TOOLS = [{
  name: "check_availability",
  description: "Check live availability and the exact total price for the guest's dates. Use for any question about availability, dates or price for specific dates.",
  parameters: {
    type: "object",
    properties: {
      check_in: { type: "string", description: "Check-in date, YYYY-MM-DD" },
      check_out: { type: "string", description: "Check-out date, YYYY-MM-DD" },
      guests: { type: "number", description: "Number of guests" },
      home: { type: "string", description: `Optional slug of one home: ${homes.map((h) => h.slug).join(", ")}. Leave out to check every home.` },
    },
    required: ["check_in", "check_out", "guests"],
  },
}];

/* ---------- request handling ---------- */
export function cleanMessages(input) {
  const list = Array.isArray(input) ? input : [];
  return list
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, m.role === "user" ? MAX_CHARS : 2000) }));
}

// Models sometimes write the tool call as text instead of using tool_calls.
export function toolCalls(out) {
  const calls = Array.isArray(out?.tool_calls) ? out.tool_calls : [];
  const norm = calls.map((c) => {
    const fn = c.function || c;
    let args = fn.arguments;
    if (typeof args === "string") { try { args = JSON.parse(args); } catch { args = {}; } }
    return { name: fn.name, arguments: args || {} };
  }).filter((c) => c.name === "check_availability");
  if (norm.length) return norm;
  const text = typeof out?.response === "string" ? out.response : "";
  const m = text.match(/\{[^{}]*"name"\s*:\s*"check_availability"[^{}]*"(?:arguments|parameters)"\s*:\s*(\{[^{}]*\})[^{}]*\}/);
  if (m) { try { return [{ name: "check_availability", arguments: JSON.parse(m[1]) }]; } catch {} }
  return [];
}

export function finishReply(text) {
  let reply = String(text || "").trim();
  const enquiry = /\[ENQUIRY\]/i.test(reply);
  reply = reply.replace(/\[ENQUIRY\]/gi, "").replace(/\s+—\s+/g, ", ").replace(/—/g, ", ").trim();
  if (/[A-Za-z0-9)]$/.test(reply)) {
    const last = reply.split(/(?<=[.!?])\s+/).pop();
    reply += /^(would|do|does|can|could|shall|should|want|are|is|will|how|what|which|when|where)\b/i.test(last) ? "?" : ".";
  }
  return { reply, enquiry };
}

const FALLBACK = `Sorry, I can't answer right now. You can call or text us on ${site.phone}, or send your details here and the team will reply.`;

export async function handleChat(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  const body = await request.json().catch(() => null);
  const messages = cleanMessages(body?.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") return json({ ok: false, error: "Bad request" }, 400);
  if (!env.AI) return json({ ok: true, reply: FALLBACK, enquiry: true });
  const today = todayET();
  const page = typeof body?.page === "string" ? body.page.slice(0, 120) : "";
  const convo = [{ role: "system", content: systemPrompt(today, page) }, ...messages];
  const found = [];
  try {
    let out = await env.AI.run(MODEL, { messages: convo, tools: TOOLS, max_tokens: 400, temperature: 0.3 });
    for (let round = 0; round < 2; round++) {
      const calls = toolCalls(out);
      if (!calls.length) break;
      const results = [];
      for (const c of calls.slice(0, 2)) {
        const r = await checkAvailability(c.arguments, today);
        if (r.ok) found.push(...r.results.filter((x) => x.available));
        results.push(r);
      }
      convo.push({ role: "assistant", content: `Checking availability: ${JSON.stringify(calls.map((c) => c.arguments))}` });
      convo.push({ role: "user", content: `[Live result from the booking system, not from the guest]\n${JSON.stringify(results)}\nNow reply to the guest using this result.` });
      out = await env.AI.run(MODEL, { messages: convo, tools: TOOLS, max_tokens: 400, temperature: 0.3 });
    }
    const { reply, enquiry } = finishReply(out?.response);
    if (!reply) return json({ ok: true, reply: FALLBACK, enquiry: true });
    const links = found.map((x) => ({ home: x.home, total: x.total, url: x.book_link }));
    // Guests who can book straight away get the booking buttons, not a form,
    // unless they asked for a person or a quote.
    const asked = /team|person|someone|call me|quote|corporate|insurance|company|enquir|inquir/i.test(messages[messages.length - 1].content);
    return json({ ok: true, reply, enquiry: enquiry && (!links.length || asked), links });
  } catch (e) {
    console.error("chat failed", e && e.message);
    return json({ ok: true, reply: FALLBACK, enquiry: true });
  }
}
