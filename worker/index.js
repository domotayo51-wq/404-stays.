import { handleChat } from "./chat.js";

// 404 Stays Worker: serves the static site, receives enquiries and runs the concierge chat.
// Enquiries are saved to the same reservations database the booking engine
// uses (its public enquiries table), then forwarded to the 404 CRM, which
// alerts the team. Set the CRM key once with:  npx wrangler secret put STAYS_CRM_KEY
const ENGINE = "https://c--0629c3a3-b603-4c8f-af7d-22db81f96252-prod.lovable.cloud";
const PUBLISHABLE_KEY = "sb_publishable_QVoqSSzp-IWXL3FzRMkm2A_nkIwi8C2"; // public browser key
const CRM_URL = "https://404luxemanagement.com/api/public/stays-enquiry";
const TYPES = new Set(["stay", "corporate", "insurance", "group"]);

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const clean = (v, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export function toEnquiry(input) {
  const d = input && typeof input === "object" ? input : {};
  if (clean(d.website)) return { spam: true };
  const name = clean(d.name, 200), email = clean(d.email, 320), phone = clean(d.phone, 50);
  const start = clean(d.start, 10), end = clean(d.end, 10);
  const occupants = Math.max(1, Math.min(500, parseInt(d.occupants, 10) || 0));
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.replace(/\D/g, "").length < 7)
    return { error: "Please enter your name, a valid email and a phone number." };
  if (!isDate(start) || (end && (!isDate(end) || end < start))) return { error: "Please check your dates." };
  if (d.consent !== true) return { error: "Please tick the box to agree to be contacted." };
  const type = TYPES.has(d.enquiryType) ? d.enquiryType : "stay";
  const lines = [
    "Source: 404stays website" + (d.page ? ` (${clean(d.page, 120)})` : ""),
    clean(d.company, 200) && `Company: ${clean(d.company, 200)}`,
    clean(d.property, 120) && `Property: ${clean(d.property, 120)}`,
    `Arrival: ${start}`,
    end ? `Departure: ${end}` : "Departure: not given",
    `Occupants: ${occupants}`,
    clean(d.segment, 80) && `Segment: ${clean(d.segment, 80)}`,
    clean(d.role, 80) && `Role: ${clean(d.role, 80)}`,
    clean(d.hospital, 120) && `Hospital: ${clean(d.hospital, 120)}`,
    clean(d.bedrooms, 20) && `Bedrooms: ${clean(d.bedrooms, 20)}`,
    clean(d.budget, 40) && `Monthly budget: ${clean(d.budget, 40)}`,
    clean(d.pets, 40) && `Pets: ${clean(d.pets, 40)}`,
    typeof d.partnerShare === "boolean" && `OK to share with partner hosts if we're full: ${d.partnerShare ? "YES" : "NO"}`,
    `Preferred location: ${clean(d.location, 80) || "Any area"}`,
    clean(d.requirements, 3000) && `Requirements: ${clean(d.requirements, 3000)}`,
  ].filter(Boolean);
  return {
    row: {
      id: crypto.randomUUID(),
      name, email, phone,
      enquiry_type: type,
      dates: end ? `${start} to ${end}` : `${start}, open-ended`,
      guests: String(occupants),
      message: lines.join("\n"),
      utm_source: clean(d.utm_source) || null,
      utm_medium: clean(d.utm_medium) || null,
      utm_campaign: clean(d.utm_campaign) || null,
      referrer: clean(d.referrer) || null,
    },
  };
}

// The CRM key comes from the Worker secret if set, otherwise from the private
// D1 config table (binding CONFIG), so it never sits in this public repo.
let crmKeyCache = null;
export async function crmKey(env) {
  if (env.STAYS_CRM_KEY) return env.STAYS_CRM_KEY;
  if (crmKeyCache && crmKeyCache.at > Date.now() - 300000) return crmKeyCache.value;
  let value = "";
  try {
    const row = env.CONFIG ? await env.CONFIG.prepare("SELECT value FROM config WHERE key = 'STAYS_CRM_KEY'").first() : null;
    value = row ? row.value : "";
  } catch (e) { console.error("config read failed", e && e.message); }
  crmKeyCache = { value, at: Date.now() };
  return value;
}

// The chat widget also runs on the booking-engine sites (404stays.com today,
// and each property's own domain), which call this Worker cross-origin.
const CHAT_ORIGINS = /^https:\/\/((www\.)?(404stays\.com|woodlandsretreatatl\.com|lithoniafamilyhome\.com|piedmontparkplace\.com|midtownparksuite\.com)|[a-z0-9-]+\.lovable\.app|404-stays\.domotayo51\.workers\.dev)$/;
export function cors(request, res) {
  const origin = request.headers.get("origin") || "";
  if (!CHAT_ORIGINS.test(origin)) return res;
  const out = new Response(res.body, res);
  out.headers.set("Access-Control-Allow-Origin", origin);
  out.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  out.headers.set("Access-Control-Allow-Headers", "Content-Type");
  out.headers.set("Access-Control-Max-Age", "86400");
  out.headers.append("Vary", "Origin");
  return out;
}

async function handleEnquiry(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ ok: false, error: "Bad request" }, 400);
  const input = await request.json().catch(() => null);
  const e = toEnquiry(input);
  if (e.spam) return json({ ok: true });
  if (e.error) return json({ ok: false, error: e.error }, 400);
  const saved = await fetch(`${ENGINE}/rest/v1/enquiries`, {
    method: "POST",
    headers: { apikey: PUBLISHABLE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(e.row),
  });
  if (!saved.ok) {
    console.error("enquiry save failed", saved.status, await saved.text().catch(() => ""));
    return json({ ok: false, error: "We couldn't save your enquiry." }, 502);
  }
  let crm = "skipped";
  const key = await crmKey(env);
  if (key) {
    try {
      const r = await fetch(CRM_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-404-key": key },
        body: JSON.stringify({ enquiry_id: e.row.id, name: e.row.name, email: e.row.email, phone: e.row.phone, enquiry_type: e.row.enquiry_type, dates: e.row.dates, guests: e.row.guests, message: e.row.message }),
        signal: AbortSignal.timeout(8000),
      });
      crm = r.ok ? "sent" : `http ${r.status}`;
    } catch {
      crm = "failed";
    }
  }
  console.log("enquiry saved", e.row.id, "crm", crm);
  return json({ ok: true, id: e.row.id });
}

// The booking engine (Lovable "404 Stays Direct") used to own 404stays.com.
// Links it has already sent out, and links it still generates, point at
// 404stays.com: admin, one-tap approve (/r/...), checkout (/book/...),
// balance payments, stay upgrades, password resets, the iCal feeds the
// channels pull, Stripe webhooks and the business pages used in outreach.
// Those paths are passed through to the engine untouched, so moving the
// domain to this site breaks none of them.
export const ENGINE_ORIGIN = "https://stays-404.lovable.app";
const ENGINE_PREFIXES = [
  "/admin", "/r/", "/request-action", "/reset-password",
  "/book/", "/booking/", "/upgrade/", "/upgrade-confirmed",
  "/business", "/lovable/", "/_serverFn", "/_server",
];
const OWN_API = new Set(["/api/enquiry", "/api/chat", "/api/health"]);

export function isEnginePath(pathname) {
  if (pathname === "/book") return true;
  if (pathname.startsWith("/api/") && !OWN_API.has(pathname)) return true;
  return ENGINE_PREFIXES.some((p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p.endsWith("/") ? p : p + "/") || pathname === p);
}

export async function toEngine(request) {
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, ENGINE_ORIGIN);
  const headers = new Headers(request.headers);
  headers.set("X-Forwarded-Host", url.host);
  headers.delete("host");
  const init = { method: request.method, headers, redirect: "manual" };
  if (!["GET", "HEAD"].includes(request.method)) init.body = await request.arrayBuffer();
  const res = await fetch(target, init);
  const out = new Response(res.body, res);
  // Keep visitors on 404stays.com if the engine redirects to its own host.
  const loc = out.headers.get("location");
  if (loc && loc.startsWith(ENGINE_ORIGIN)) out.headers.set("location", url.origin + loc.slice(ENGINE_ORIGIN.length));
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if ((url.pathname === "/api/enquiry" || url.pathname === "/api/chat") && request.method === "OPTIONS") return cors(request, new Response(null, { status: 204 }));
    if (url.pathname === "/api/enquiry") return cors(request, await handleEnquiry(request, env));
    if (url.pathname === "/api/chat") return cors(request, await handleChat(request, env));
    if (url.pathname === "/api/health") return json({ ok: true, crm: Boolean(await crmKey(env)), chat: Boolean(env.AI) });
    if (isEnginePath(url.pathname)) return toEngine(request);
    const res = await env.ASSETS.fetch(request);
    // The engine's own scripts and styles live under /assets/ too, with hashed names.
    if (res.status === 404 && url.pathname.startsWith("/assets/")) return toEngine(request);
    return res;
  },
};
