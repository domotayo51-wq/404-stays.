// Builds the static 404 Stays website into public/ from the data/ folder.
// No dependencies: run with `node scripts/build.mjs`.
// To add a home: add it to data/properties.json, run the photo import
// workflow (or add photos to public/photos/<slug>/), then rebuild.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const site = read("data/site.json");
const homes = read("data/properties.json");
const audiences = read("data/audiences.json");
const photos = read("data/photos.json");
const healthcare = read("data/healthcare.json");
const PUB = join(ROOT, "public");
const YEAR = new Date().getUTCFullYear();
const pages = [];

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n) => "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const baths = (n) => `${n} ${n === 1 ? "bath" : "baths"}`;
const homeBy = (slug) => homes.find((h) => h.slug === slug);

function write(path, html) {
  const file = join(PUB, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

/** Photo list for a home, curated by data/properties.json (hero, card, skip). */
function gallery(h) {
  const list = (photos[h.slug] ?? []).filter((p) => !(h.photos?.skip ?? []).includes(p.n));
  return list.map((p) => ({ ...p, src: `/photos/${h.slug}/${p.n}.webp`, small: `/photos/${h.slug}/${p.n}-800.webp`, landscape: p.w >= p.h }));
}
function pick(h, key) {
  const list = gallery(h);
  const chosen = h.photos?.[key] && list.find((p) => p.n === h.photos[key]);
  return chosen ?? list.find((p) => p.landscape) ?? list[0] ?? null;
}
/** Room-by-room tour chapters, from data/properties.json "tour". */
function tourData(h) {
  const byN = Object.fromEntries(gallery(h).map((p) => [p.n, p]));
  return (h.tour ?? []).map((c) => ({
    room: c.room,
    caption: c.caption,
    photos: c.photos.map((n) => byN[n]).filter(Boolean).map((p) => ({ src: p.src, small: p.small, w: p.w, h: p.h })),
  })).filter((c) => c.photos.length);
}
function tourButton(h, label = "Virtual tour", cls = "btn btn-ghost") {
  return `<a class="${cls}" href="/stays/${h.slug}/#tour" data-tour-link="${h.slug}">${label}</a>`;
}

function img(p, alt, { sizes = "100vw", eager = false, cls = "" } = {}) {
  if (!p) return `<div class="ph-empty ${cls}" aria-hidden="true"></div>`;
  return `<img class="${cls}" src="${p.src}" srcset="${p.small} 800w, ${p.src} ${p.w}w" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

const LOGO = `<svg class="logo-mark" viewBox="0 0 132 40" role="img" aria-label="404 Stays"><text x="0" y="27" font-family="'Cormorant Garamond',Georgia,serif" font-size="30" font-weight="500" letter-spacing="2" fill="currentColor">404</text><line x1="57" y1="8" x2="57" y2="32" stroke="#A6926E" stroke-width="1"/><text x="66" y="25" font-family="Inter,Arial,sans-serif" font-size="11.5" letter-spacing="4.2" fill="currentColor">STAYS</text></svg>`;

const NAV = [
  ["/#stays", "Residences"],
  ["/corporate-housing/", "Corporate"],
  ["/insurance-housing/", "Insurance"],
  ["/extended-stays/", "Extended stays"],
  ["/contact/", "Contact"],
];

function layout({ path, title, description, image, body, jsonLd = [], bodyClass = "", noindex = false }) {
  pages.push({ path, noindex });
  const url = site.origin + path;
  const og = image ? site.origin + image : site.origin + "/photos/midtown-park-suite/01.webp";
  const ld = jsonLd.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`).join("");
  return `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<meta property="og:type" content="website">
<meta property="og:site_name" content="404 Stays">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${og}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#181818">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=Inter:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/assets/styles.css">
<script>window.SITE=${JSON.stringify({ engine: site.engine, minNights: site.minNights, directDiscountPercent: site.directDiscountPercent, analytics: site.analytics, homes: Object.fromEntries(homes.map((h) => [h.slug, { propertyId: h.engine.propertyId, bookingSite: h.bookingSite }])) })};</script>
<script src="/assets/app.js" defer></script>
<script src="/assets/chat.js" defer></script>
${ld}
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header" data-header>
  <div class="wrap header-inner">
    <a class="logo" href="/" aria-label="404 Stays home">${LOGO}</a>
    <nav class="main-nav" aria-label="Main" id="main-nav">
      ${NAV.map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}
    </nav>
    <a class="btn btn-sm header-cta" href="/#search">Book direct</a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="main-nav" data-menu><span></span><span></span><span class="sr">Menu</span></button>
  </div>
</header>
<main id="main">
${body}
</main>
${footer()}
<div class="consent" data-consent hidden role="region" aria-label="Cookie preferences">
  <p>We use cookies to measure visits and improve our ads. Essential cookies are always on.</p>
  <div><button class="btn btn-sm" type="button" data-consent-accept>Accept</button><button class="btn btn-sm btn-ghost" type="button" data-consent-decline>Decline</button></div>
</div>
</body>
</html>
`;
}

function footer() {
  return `<footer class="site-footer">
  <div class="wrap footer-grid">
    <div>
      <a class="logo" href="/" aria-label="404 Stays home">${LOGO}</a>
      <p class="muted">${esc(site.headline)}<br>${esc(site.city)}</p>
    </div>
    <div>
      <h2 class="foot-h">Residences</h2>
      <ul>${homes.map((h) => `<li><a href="/stays/${h.slug}/">${esc(h.name)}</a></li>`).join("")}</ul>
    </div>
    <div>
      <h2 class="foot-h">Business stays</h2>
      <ul>${audiences.map((a) => `<li><a href="/${a.slug}/">${esc(a.nav)}</a></li>`).join("")}</ul>
    </div>
    <div>
      <h2 class="foot-h">Contact</h2>
      <ul>
        <li><a href="tel:${site.phoneHref}">${esc(site.phone)}</a></li>
        <li><a href="mailto:${site.email}">${esc(site.email)}</a></li>
        <li><a href="/contact/">Send an enquiry</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap foot-legal">
    <span>© ${YEAR} 404 Stays · Atlanta, Georgia</span>
    <span><a href="/privacy/">Privacy</a> · <a href="/booking-policies/">Booking policies</a> · <button type="button" class="linklike" data-consent-open>Cookie settings</button></span>
  </div>
</footer>`;
}

function ratingBadge(h) {
  if (!h.rating) return "";
  return `<span class="rating" title="Average from ${h.rating.count} verified ${esc(h.rating.source)} reviews"><span aria-hidden="true">★</span> ${h.rating.value.toFixed(1)} <span class="muted">· ${h.rating.count} reviews</span></span>`;
}

function facts(h) {
  return `${plural(h.bedrooms, "bedroom")} · ${baths(h.bathrooms)} · Sleeps ${h.sleeps}`;
}

function card(h, { sizes = "(min-width: 1100px) 33vw, (min-width: 700px) 50vw, 100vw" } = {}) {
  const p = pick(h, "card");
  return `<article class="card" data-home="${h.slug}" data-area="${esc(h.area)}" data-sleeps="${h.sleeps}">
  <a class="card-img" href="/stays/${h.slug}/" data-carry>${img(p, `${h.name}, ${h.area}, Atlanta`, { sizes })}
    <span class="card-tag" data-avail-tag hidden></span></a>
  <div class="card-body">
    <div class="card-top"><span class="eyebrow">${esc(h.area)}</span>${ratingBadge(h)}</div>
    <h3><a href="/stays/${h.slug}/" data-carry>${esc(h.name)}</a></h3>
    <p class="muted">${facts(h)}</p>
    <p>${esc(h.summary)}</p>
    <div class="card-price"><span data-price>From <strong>${money(h.rate)}</strong> / night</span><span class="small muted" data-quote></span></div>
    <div class="card-actions">
      <a class="btn" href="${h.bookingSite}/" data-book="${h.slug}" rel="noopener">Book direct</a>
      <a class="btn btn-ghost" href="/stays/${h.slug}/" data-carry>View home</a>
    </div>
    ${h.tour?.length ? `<a class="tour-link" href="/stays/${h.slug}/#tour">Take the virtual tour <span aria-hidden="true">→</span></a>` : ""}
  </div>
</article>`;
}

function searchForm({ id = "search", compact = false } = {}) {
  const areas = [...new Set(homes.map((h) => h.area))];
  const maxGuests = Math.max(...homes.map((h) => h.sleeps));
  return `<form class="search${compact ? " search-compact" : ""}" id="${id}" data-search novalidate>
  <label class="f f-loc"><span>Location</span><select name="area"><option value="">All Atlanta</option>${areas.map((a) => `<option>${esc(a)}</option>`).join("")}</select></label>
  <label class="f"><span>Check-in</span><input type="date" name="checkIn" required></label>
  <label class="f"><span>Check-out</span><input type="date" name="checkOut" required></label>
  <label class="f f-guests"><span>Guests</span><select name="guests">${Array.from({ length: maxGuests }, (_, i) => `<option value="${i + 1}"${i === 1 ? " selected" : ""}>${plural(i + 1, "guest")}</option>`).join("")}</select></label>
  <button class="btn btn-gold" type="submit">Find my stay</button>
  <p class="search-note" data-search-msg role="status">${site.minNights}-night minimum. Live availability and prices from our booking system.</p>
</form>`;
}

function faqBlock(list, heading = "Good to know") {
  return `<section class="section faq" aria-labelledby="faq-h"><div class="wrap narrow">
  <p class="eyebrow">Questions</p><h2 id="faq-h">${esc(heading)}</h2>
  ${list.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}
</div></section>`;
}

function enquiryForm({ type = "corporate", heading = "Tell us what you need", lead = "", property = "", compact = false } = {}) {
  const areas = ["Any area", ...new Set(homes.map((h) => h.area))];
  return `<form class="enquiry" data-enquiry novalidate>
  <input type="hidden" name="enquiryType" value="${type}">
  <input type="hidden" name="property" value="${esc(property)}">
  <div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
  ${heading ? `<h2>${esc(heading)}</h2>` : ""}${lead ? `<p class="muted">${esc(lead)}</p>` : ""}
  <div class="grid-2">
    <label class="f"><span>Full name *</span><input name="name" required autocomplete="name" maxlength="200"></label>
    <label class="f"><span>Company${type === "stay" ? " (optional)" : ""}</span><input name="company" autocomplete="organization" maxlength="200"></label>
    <label class="f"><span>Email *</span><input type="email" name="email" required autocomplete="email" maxlength="320"></label>
    <label class="f"><span>Telephone *</span><input type="tel" name="phone" required autocomplete="tel" maxlength="50"></label>
    <label class="f"><span>Arrival date *</span><input type="date" name="start" required></label>
    <label class="f"><span>Departure date</span><input type="date" name="end"></label>
    <label class="f"><span>Number of occupants *</span><input type="number" name="occupants" min="1" max="500" value="1" required inputmode="numeric"></label>
    <label class="f"><span>Preferred location</span><select name="location">${areas.map((a) => `<option>${esc(a)}</option>`).join("")}</select></label>
  </div>
  <label class="f"><span>Accommodation requirements</span><textarea name="requirements" rows="${compact ? 3 : 4}" maxlength="3000" placeholder="Bedrooms, parking, accessibility, budget, who is paying, anything else"></textarea></label>
  <label class="check"><input type="checkbox" name="consent" required> <span>I agree to be contacted about this enquiry by phone, text or email. See our <a href="/privacy/">privacy policy</a>.</span></label>
  <button class="btn" type="submit">Send enquiry</button>
  <p class="form-msg" data-form-msg role="status" aria-live="polite"></p>
</form>`;
}

const ORG = {
  "@context": "https://schema.org",
  "@type": "LodgingBusiness",
  name: "404 Stays",
  url: site.origin,
  email: site.email,
  telephone: site.phoneHref,
  address: { "@type": "PostalAddress", addressLocality: "Atlanta", addressRegion: "GA", addressCountry: "US" },
  image: site.origin + "/photos/midtown-park-suite/01.webp",
};

// ---------- home page ----------
function homePage() {
  const heroHome = homeBy(site.heroHome ?? "woodlands-retreat");
  const hero = pick(heroHome, "hero");
  const allReviews = homes.flatMap((h) => h.reviews.map((r) => ({ ...r, home: h }))).sort((a, b) => a.text.length - b.text.length).slice(0, 6);
  const rated = homes.filter((h) => h.rating);
  const ratedCount = rated.reduce((s, h) => s + h.rating.count, 0);
  const body = `
<section class="hero">
  <div class="hero-media">${img(hero, `${heroHome.name}, ${heroHome.area}`, { eager: true, cls: "hero-img" })}</div>
  <div class="hero-shade"></div>
  <div class="wrap hero-inner">
    <p class="eyebrow light">Furnished homes · Atlanta</p>
    <h1>Exceptional homes.<br>Effortless stays.</h1>
    <p class="hero-sub">${esc(site.subheadline)}</p>
  </div>
  <div class="wrap hero-search">${searchForm()}</div>
</section>

<section class="trust" aria-label="Why guests book with us">
  <div class="wrap trust-row">
    ${ratedCount ? `<div><strong>5.0 ★</strong><span>${ratedCount} verified Airbnb reviews across our Midtown homes</span></div>` : ""}
    <div><strong>${site.directDiscountPercent}% off</strong><span>when you book direct</span></div>
    <div><strong>Keyless</strong><span>self check-in, any hour</span></div>
    <div><strong>Secure</strong><span>payment by Stripe</span></div>
  </div>
</section>

<section class="section" id="stays" aria-labelledby="stays-h">
  <div class="wrap">
    <div class="section-head">
      <div><p class="eyebrow">The collection</p><h2 id="stays-h">Our residences</h2></div>
      <p class="muted" data-results role="status">${homes.length} homes across Atlanta, from Midtown apartments to private family houses.</p>
    </div>
    <div class="cards cards-2" data-cards>
      ${homes.map((h) => card(h)).join("")}
    </div>
    <p class="empty" data-empty hidden>No homes match those dates and guests. Try different dates, or <a href="/contact/">tell us what you need</a> and we will help.</p>
  </div>
</section>

${(() => {
  const th = homeBy(site.heroHome ?? "woodlands-retreat"); const t = tourData(th);
  if (!t.length) return "";
  return `<section class="step-inside" aria-labelledby="inside-h">
  <div class="wrap">
    <div class="section-head"><div><p class="eyebrow">Step inside</p><h2 id="inside-h">Tour ${esc(th.name)} from here.</h2></div>
    <p class="muted">Move room by room through the house, then explore every residence the same way.</p></div>
    <div class="inline-tour" data-inline-tour>
      <div class="it-stage">${t.map((c, i) => `<figure class="it-slide${i === 0 ? " on" : ""}" data-it-slide="${i}"><img src="${c.photos[0].src}" srcset="${c.photos[0].small} 800w, ${c.photos[0].src} ${c.photos[0].w}w" sizes="(min-width: 1240px) 1160px, 100vw" alt="${esc(th.name)}, ${esc(c.room)}" ${i === 0 ? "" : 'loading="lazy"'} width="${c.photos[0].w}" height="${c.photos[0].h}"><figcaption><span class="it-num">${String(i + 1).padStart(2, "0")} / ${String(t.length).padStart(2, "0")}</span><strong>${esc(c.room)}</strong><span>${esc(c.caption)}</span></figcaption></figure>`).join("")}</div>
      <div class="it-tabs" role="tablist" aria-label="Rooms">${t.map((c, i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-it-tab="${i}">${esc(c.room)}</button>`).join("")}</div>
      <div class="it-actions"><a class="btn" href="/stays/${th.slug}/#tour">Enter the full tour</a><a class="btn btn-ghost" href="/stays/${th.slug}/">View the home</a></div>
    </div>
  </div>
</section>`;
})()}

<section class="split dark">
  <div class="split-media">${img(pick(homeBy("lithonia-family-home"), "card"), "A furnished bedroom at Lithonia Family Home", { sizes: "(min-width: 900px) 50vw, 100vw" })}</div>
  <div class="split-copy">
    <p class="eyebrow">Corporate, insurance & extended stays</p>
    <h2>Housing for teams, families and longer assignments.</h2>
    <p>Furnished apartments and multi-bedroom houses with full kitchens, workspaces and parking. Weekly stays save 10% and monthly stays save 20%, with one team handling everything from quote to check-out.</p>
    <ul class="link-list">
      ${audiences.slice(0, 8).map((a) => `<li><a href="/${a.slug}/">${esc(a.nav)}<span aria-hidden="true">→</span></a></li>`).join("")}
    </ul>
    <a class="btn" href="/corporate-housing/#enquire">Request a quote</a>
  </div>
</section>

${allReviews.length ? `<section class="section reviews" aria-labelledby="rev-h">
  <div class="wrap">
    <div class="section-head"><div><p class="eyebrow">Guest reviews</p><h2 id="rev-h">In our guests' words</h2></div><p class="muted">Verified reviews from guests who stayed with us on Airbnb.</p></div>
    <div class="quotes">
      ${allReviews.map((r) => `<figure class="quote"><div class="stars" aria-label="5 out of 5 stars">★★★★★</div><blockquote>${esc(r.text)}</blockquote><figcaption>${esc(r.name)} · ${esc(r.month)} · <a href="/stays/${r.home.slug}/">${esc(r.home.name)}</a></figcaption></figure>`).join("")}
    </div>
  </div>
</section>` : ""}

<section class="section ivory" aria-labelledby="why-h">
  <div class="wrap">
    <p class="eyebrow">The 404 Stays standard</p><h2 id="why-h">Hotel standards, with room to live.</h2>
    <div class="pillars">
      <div><h3>Whole homes</h3><p>Private apartments and houses, never shared. Full kitchens, real living space and fast WiFi.</p></div>
      <div><h3>Effortless arrival</h3><p>Keyless self check-in from ${esc(homes[0].checkIn)}. Arrive whenever your day allows.</p></div>
      <div><h3>Better direct</h3><p>Book here for ${site.directDiscountPercent}% off, plus automatic weekly and monthly savings.</p></div>
      <div><h3>A real team</h3><p>Questions before or during your stay go to our Atlanta reservations team.</p></div>
    </div>
  </div>
</section>

${faqBlock([
  ["How does booking work?", `Choose your dates and guests, select a home and you will see the exact total, including cleaning and any discounts, before you pay securely by card. ${site.depositNote}`],
  ["What is the minimum stay?", `${site.minNights} nights. Stays of 7 nights or more save 10% and stays of 28 nights or more save 20% on the nightly rate.`],
  ["What is the cancellation policy?", site.cancellation],
  ["What are the house rules?", `${site.houseRules.join(". ")}. Check-in is from 3:00 PM and check-out is by 11:00 AM.`],
  ["Do you accommodate corporate and insurance stays?", "Yes. See our corporate housing and insurance relocation pages, or send us an enquiry with your dates and requirements."],
  ["How do I contact you?", `Call or text ${site.phone}, or email ${site.email}.`],
], "Frequently asked questions")}

<section class="section cta-band"><div class="wrap cta-inner">
  <h2>Planning a longer or larger stay?</h2>
  <p>Tell us the dates, number of people and area. We reply with options and clear pricing.</p>
  <div class="cta-actions"><a class="btn btn-gold" href="/contact/">Send an enquiry</a><a class="btn btn-ghost" href="tel:${site.phoneHref}">Call ${esc(site.phone)}</a></div>
</div></section>`;
  const faqLd = { "@context": "https://schema.org", "@type": "WebSite", name: "404 Stays", url: site.origin };
  return layout({
    path: "/",
    title: "404 Stays | Luxury Furnished Homes & Apartments in Atlanta",
    description: "Exceptional homes. Effortless stays. Beautifully furnished apartments and private homes across Atlanta for leisure, corporate and extended stays. Book direct and save.",
    image: hero?.src,
    body,
    bodyClass: "page-home",
    jsonLd: [ORG, faqLd],
  });
}

// ---------- property pages ----------
function propertyPage(h) {
  const list = gallery(h);
  const hero = pick(h, "hero");
  const tourOrder = (h.tour ?? []).flatMap((c) => c.photos);
  const rank = (p) => { const i = tourOrder.indexOf(p.n); return i < 0 ? 999 : i; };
  const rest = list.filter((p) => !hero || p.n !== hero.n).sort((a, b) => rank(a) - rank(b));
  const ordered = [hero, ...rest].filter(Boolean);
  const tour = tourData(h);
  const others = homes.filter((o) => o.slug !== h.slug).sort((a, b) => (b.area === h.area) - (a.area === h.area)).slice(0, 3);
  const mapQ = encodeURIComponent(`${h.area}, Atlanta, GA`);
  const body = `
<section class="p-hero">
  <div class="p-gallery" data-gallery="${h.slug}">
    ${ordered.slice(0, 5).map((p, i) => `<button type="button" class="p-tile p-tile-${i}" data-open="${i}" aria-label="Open photo ${i + 1} of ${ordered.length}">${img(p, `${h.name}, photo ${i + 1}`, { eager: i === 0, sizes: i === 0 ? "(min-width: 900px) 60vw, 100vw" : "(min-width: 900px) 20vw, 50vw" })}</button>`).join("")}
    <div class="p-hero-actions">
      ${tour.length ? `<button type="button" class="btn btn-sm btn-gold" data-tour-open="0">Start the virtual tour</button>` : ""}
      ${ordered.length > 1 ? `<button type="button" class="btn btn-sm btn-light" data-open="0">View all ${ordered.length} photos</button>` : ""}
    </div>
  </div>
  <template data-tour data-name="${esc(h.name)}" data-reserve="#book">${JSON.stringify(tour)}</template>
  <template data-photos>${JSON.stringify(ordered.map((p, i) => ({ src: p.src, small: p.small, w: p.w, h: p.h, alt: `${h.name}, photo ${i + 1}` })))}</template>
</section>

<div class="wrap p-layout">
  <article class="p-main">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/#stays">Residences</a> / <span>${esc(h.name)}</span></nav>
    <p class="eyebrow">${esc(h.area)} · Atlanta</p>
    <h1>${esc(h.name)}</h1>
    <p class="p-tagline">${esc(h.tagline)}</p>
    <ul class="p-facts">
      <li><strong>${h.bedrooms}</strong> ${h.bedrooms === 1 ? "bedroom" : "bedrooms"}</li>
      <li><strong>${h.bathrooms}</strong> ${h.bathrooms === 1 ? "bathroom" : "bathrooms"}</li>
      <li><strong>${h.sleeps}</strong> guests</li>
      ${h.rating ? `<li><strong>${h.rating.value.toFixed(1)} ★</strong> ${h.rating.count} reviews</li>` : ""}
    </ul>
    <div class="prose">${h.intro.map((p) => `<p>${esc(p)}</p>`).join("")}</div>

    ${tour.length ? `<section class="tour-chapters" id="tour" aria-labelledby="tour-h">
      <div class="tour-head"><div><p class="eyebrow">Virtual tour</p><h2 id="tour-h" class="h3">Walk through ${esc(h.name)}</h2></div>
      <button type="button" class="btn btn-sm" data-tour-open="0">Start tour</button></div>
      <div class="chapter-grid">${tour.map((c, i) => `<button type="button" class="chapter" data-tour-open="${i}">
        <span class="chapter-img"><img src="${c.photos[0].small}" alt="" loading="lazy" decoding="async" width="${c.photos[0].w}" height="${c.photos[0].h}"></span>
        <span class="chapter-num">${String(i + 1).padStart(2, "0")}</span>
        <span class="chapter-name">${esc(c.room)}</span>
        <span class="chapter-count">${c.photos.length} ${c.photos.length === 1 ? "view" : "views"}</span>
      </button>`).join("")}</div>
    </section>` : ""}

    <h2 class="h3">What this home offers</h2>
    <ul class="amenities">${h.amenities.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>

    <h2 class="h3">Location</h2>
    <p>${esc(h.name)} is in ${esc(h.area)}, Atlanta. The exact address is shared with confirmed guests.</p>
    <ul class="nearby">${h.nearby.map(([place, time]) => `<li><span>${esc(place)}</span><span class="muted">${esc(time)}</span></li>`).join("")}</ul>
    <p><a class="textlink" href="https://www.google.com/maps/search/?api=1&query=${mapQ}" rel="noopener" target="_blank">View ${esc(h.area)} on Google Maps</a></p>

    ${h.reviews.length ? `<h2 class="h3">Guest reviews ${ratingBadge(h)}</h2>
    <div class="p-reviews">${h.reviews.map((r) => `<figure class="quote"><div class="stars" aria-label="5 out of 5 stars">★★★★★</div><blockquote>${esc(r.text)}</blockquote><figcaption>${esc(r.name)} · ${esc(r.month)} · via ${esc(r.source)}</figcaption></figure>`).join("")}</div>` : ""}

    <h2 class="h3" id="policies">Booking policies</h2>
    <dl class="policies">
      <div><dt>Check-in / check-out</dt><dd>From ${esc(h.checkIn)} / by ${esc(h.checkOut)}, keyless self check-in</dd></div>
      <div><dt>Minimum stay</dt><dd>${site.minNights} nights</dd></div>
      <div><dt>Nightly rate</dt><dd>From ${money(h.rate)}${h.weekendRate ? `, ${money(h.weekendRate)} on Friday and Saturday nights` : ""}</dd></div>
      <div><dt>Cleaning fee</dt><dd>${money(h.cleaningFee)} per stay</dd></div>
      <div><dt>Discounts</dt><dd>${h.weeklyDiscount}% off 7+ nights, ${h.monthlyDiscount}% off 28+ nights, plus ${site.directDiscountPercent}% for booking direct</dd></div>
      <div><dt>Payment</dt><dd>${esc(site.depositNote)}</dd></div>
      <div><dt>Cancellation</dt><dd>${esc(site.cancellation)}</dd></div>
      <div><dt>House rules</dt><dd>${site.houseRules.join(" · ")}</dd></div>
    </dl>

    ${faqBlock(h.faqs, `${h.name} FAQs`).replace('class="section faq"', 'class="faq faq-inline"')}

    <section class="p-enquire" id="enquire">
      ${enquiryForm({ type: "stay", heading: "Planning an extended or company stay?", lead: `Tell us your dates and needs and we will come back with a quote for ${h.name}.`, property: h.name, compact: true })}
    </section>
  </article>

  <aside class="p-aside">
    <div class="book-box" data-book-box="${h.slug}" id="book">
      <p class="book-price" data-price><strong>${money(h.rate)}</strong> <span class="muted">/ night from</span></p>
      ${h.rating ? `<p class="small">${ratingBadge(h)}</p>` : ""}
      <form class="book-form" data-book-form novalidate>
        <div class="grid-2 tight">
          <label class="f"><span>Check-in</span><input type="date" name="checkIn" required></label>
          <label class="f"><span>Check-out</span><input type="date" name="checkOut" required></label>
        </div>
        <label class="f"><span>Guests</span><select name="guests">${Array.from({ length: h.sleeps }, (_, i) => `<option value="${i + 1}"${i === 1 ? " selected" : ""}>${plural(i + 1, "guest")}</option>`).join("")}</select></label>
        <div class="quote-box" data-quote-box hidden></div>
        <button class="btn btn-block" type="submit" data-book-btn>Check availability</button>
      </form>
      <p class="small muted center">${site.minNights}-night minimum · You won't be charged until you confirm on the secure checkout.</p>
      <p class="small center"><a class="textlink" href="#enquire">Monthly or company stay? Request a quote</a></p>
    </div>
  </aside>
</div>

<section class="section ivory"><div class="wrap">
  <p class="eyebrow">You may also like</p><h2>More 404 Stays residences</h2>
  <div class="cards">${others.map((o) => card(o)).join("")}</div>
</div></section>

<div class="sticky-book" data-sticky>
  <div><strong data-sticky-price>${money(h.rate)}</strong> <span class="muted">/ night from</span><br><span class="small muted" data-sticky-dates>Add dates for exact price</span></div>
  <a class="btn" href="#book" data-sticky-btn>Check dates</a>
</div>`;
  const ld = {
    "@context": "https://schema.org",
    "@type": "VacationRental",
    name: h.name,
    description: h.tagline,
    url: `${site.origin}/stays/${h.slug}/`,
    image: ordered.slice(0, 8).map((p) => site.origin + p.src),
    identifier: h.slug,
    brand: { "@type": "Brand", name: "404 Stays" },
    address: { "@type": "PostalAddress", addressLocality: h.area === "Lithonia" ? "Lithonia" : "Atlanta", addressRegion: "GA", addressCountry: "US" },
    checkinTime: "15:00",
    checkoutTime: "11:00",
    containsPlace: { "@type": "Accommodation", additionalType: h.type === "House" ? "EntirePlace" : "EntirePlace", numberOfBedrooms: h.bedrooms, numberOfBathroomsTotal: h.bathrooms, occupancy: { "@type": "QuantitativeValue", value: h.sleeps }, amenityFeature: h.amenities.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })) },
    ...(h.rating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: h.rating.value, reviewCount: h.rating.count, bestRating: 5 } } : {}),
    ...(h.reviews.length ? { review: h.reviews.map((r) => ({ "@type": "Review", author: { "@type": "Person", name: r.name }, reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 }, reviewBody: r.text })) } : {}),
  };
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Home", "/"], ["Residences", "/#stays"], [h.name, `/stays/${h.slug}/`]].map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: site.origin + p })) };
  return layout({
    path: `/stays/${h.slug}/`,
    title: `${h.name} | ${h.type === "House" ? `${h.bedrooms}-Bedroom House` : "1-Bedroom Apartment"} in ${h.area}, Atlanta | 404 Stays`,
    description: `${h.tagline} ${facts(h)}. From ${money(h.rate)} a night. Book direct with 404 Stays.`,
    image: hero?.src,
    body,
    bodyClass: "page-property",
    jsonLd: [ld, crumbs],
  });
}

// ---------- audience pages ----------
function audiencePage(a) {
  const featured = a.homes.map(homeBy).filter(Boolean);
  const heroP = pick(featured[0], "hero");
  const body = `
<section class="a-hero">
  <div class="a-hero-media">${img(heroP, `${featured[0].name}, ${featured[0].area}`, { eager: true })}</div>
  <div class="hero-shade"></div>
  <div class="wrap a-hero-inner">
    <p class="eyebrow light">${esc(a.eyebrow)}</p>
    <h1>${esc(a.h1)}</h1>
    <p class="hero-sub">${esc(a.lead)}</p>
    <div class="cta-actions"><a class="btn btn-gold" href="#enquire">Request a quote</a><a class="btn btn-ghost light" href="tel:${site.phoneHref}">Call ${esc(site.phone)}</a></div>
  </div>
</section>
<section class="section"><div class="wrap">
  <div class="pillars">${a.points.map(([t, d]) => `<div><h2 class="h3">${esc(t)}</h2><p>${esc(d)}</p></div>`).join("")}</div>
</div></section>
<section class="section ivory"><div class="wrap">
  <div class="section-head"><div><p class="eyebrow">Recommended homes</p><h2>Residences that suit this stay</h2></div><p class="muted">Live availability and exact pricing on each home.</p></div>
  <div class="cards">${featured.map((h) => card(h)).join("")}</div>
</div></section>
<section class="section" id="enquire"><div class="wrap enquire-grid">
  <div>
    <p class="eyebrow">Get a quote</p>
    <h2>Tell us about the stay.</h2>
    <p>Share the dates, number of occupants and requirements. Our reservations team replies with suitable homes and clear pricing, usually the same business day.</p>
    <ul class="contact-lines">
      <li><span class="muted">Call or text</span> <a href="tel:${site.phoneHref}">${esc(site.phone)}</a></li>
      <li><span class="muted">Email</span> <a href="mailto:${site.email}">${esc(site.email)}</a></li>
    </ul>
  </div>
  ${enquiryForm({ type: a.enquiryType, heading: "", lead: "" })}
</div></section>
${faqBlock(a.faqs)}`;
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: a.faqs.map(([q, t]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: t } })) };
  const svc = { "@context": "https://schema.org", "@type": "Service", name: a.h1, serviceType: a.nav, provider: { "@type": "LodgingBusiness", name: "404 Stays", url: site.origin }, areaServed: { "@type": "City", name: "Atlanta" }, description: a.description };
  return layout({ path: `/${a.slug}/`, title: a.title, description: a.description, image: heroP?.src, body, bodyClass: "page-audience", jsonLd: [svc, faqLd] });
}

// ---------- healthcare page ----------
/** Typical 30-night total, using the same discounts as the booking engine's quote. */
function monthEstimate(h) {
  const weekend = h.weekendRate || h.rate;
  const nightly = (30 * (5 * h.rate + 2 * weekend)) / 7;
  const total = nightly * (1 - h.monthlyDiscount / 100) * (1 - site.directDiscountPercent / 100) + h.cleaningFee;
  return Math.ceil(total / 10) * 10;
}

function healthcareForm(kind) {
  const agency = kind === "agency";
  const hospitals = healthcare.hospitals.map((x) => x.name);
  const opt = (list) => list.map((o) => `<option>${esc(o)}</option>`).join("");
  return `<form class="enquiry" data-enquiry novalidate>
  <input type="hidden" name="enquiryType" value="${agency ? "corporate" : "stay"}">
  <input type="hidden" name="segment" value="${agency ? "Healthcare staffing agency or hospital" : "Healthcare professional"}">
  <div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
  <div class="grid-2">
    <label class="f"><span>Full name *</span><input name="name" required autocomplete="name" maxlength="200"></label>
    ${agency
      ? `<label class="f"><span>Agency or hospital *</span><input name="company" required autocomplete="organization" maxlength="200"></label>`
      : `<label class="f"><span>I am a</span><select name="role">${opt(healthcare.roles)}</select></label>`}
    <label class="f"><span>Email *</span><input type="email" name="email" required autocomplete="email" maxlength="320"></label>
    <label class="f"><span>Phone *</span><input type="tel" name="phone" required autocomplete="tel" maxlength="50"></label>
    <label class="f"><span>${agency ? "Where will they work?" : "Where will you work?"}</span><select name="hospital"><option value="">Not sure yet</option>${opt(hospitals)}<option>Another location</option></select></label>
    <label class="f"><span>${agency ? "How many staff? *" : "How many people? *"}</span><input type="number" name="occupants" min="1" max="500" value="${agency ? 2 : 1}" required inputmode="numeric"></label>
    <label class="f"><span>Move-in date *</span><input type="date" name="start" required></label>
    <label class="f"><span>Move-out date</span><input type="date" name="end"></label>
    <label class="f"><span>Bedrooms</span><select name="bedrooms">${opt(["Any", "1", "2", "3", "4 or more"])}</select></label>
    <label class="f"><span>${agency ? "Monthly budget per person" : "Monthly budget"}</span><select name="budget">${opt(["Not sure yet", "Under $1,500", "$1,500 to $2,000", "$2,000 to $2,500", "$2,500 to $3,000", "$3,000 to $4,000", "Over $4,000"])}</select></label>
    ${agency ? "" : `<label class="f"><span>Pets</span><select name="pets">${opt(["No pets", "Yes, a cat", "Yes, a dog", "Yes, other"])}</select></label>`}
  </div>
  <label class="f"><span>Anything else?</span><textarea name="requirements" rows="3" maxlength="3000" placeholder="${agency ? "Units needed, billing, how often you place staff in Atlanta" : "Parking, night shifts, sharing with a colleague, how you're paid"}"></textarea></label>
  <label class="check"><input type="checkbox" name="consent" required> <span>I agree to be contacted about this request by phone, text or email. See our <a href="/privacy/">privacy policy</a>.</span></label>
  <label class="check"><input type="checkbox" name="partnerShare"> <span>Optional: if your homes are full or don't fit, you can share this request with a partner host or broker who may contact me.</span></label>
  <button class="btn" type="submit">${agency ? "Request agency housing" : "Send my dates"}</button>
  <p class="form-msg" data-form-msg role="status" aria-live="polite"></p>
</form>`;
}

function healthcarePage(a) {
  const featured = a.homes.map(homeBy).filter(Boolean);
  const heroP = pick(featured[0], "hero");
  const nearest = (h) => healthcare.hospitals
    .flatMap((x) => x.homes.filter(([slug]) => slug === h.slug).map(([, min]) => [x.name, min]))
    .sort((x, y) => x[1] - y[1]).slice(0, 3);
  const homeCard = (h) => {
    const total = monthEstimate(h);
    return `<article class="card" data-home="${h.slug}">
  <a class="card-img" href="/stays/${h.slug}/">${img(pick(h, "card"), `${h.name}, ${h.area}, Atlanta`, { sizes: "(min-width: 760px) 50vw, 100vw" })}</a>
  <div class="card-body">
    <div class="card-top"><span class="eyebrow">${esc(h.area)}</span>${ratingBadge(h)}</div>
    <h3><a href="/stays/${h.slug}/">${esc(h.name)}</a></h3>
    <p class="muted">${facts(h)}</p>
    <p class="hc-month"><strong>About ${money(total)}</strong> for 30 nights${h.bedrooms > 1 ? `<br><span class="small muted">Around ${money(Math.ceil(total / h.bedrooms / 10) * 10)} per bedroom if ${h.bedrooms} of you share</span>` : ""}</p>
    <ul class="nearby">${nearest(h).map(([n, m]) => `<li><span>${esc(n)}</span><span class="muted">${m} min</span></li>`).join("")}</ul>
    <div class="card-actions">
      <a class="btn" href="/stays/${h.slug}/#book">Check dates</a>
      <a class="btn btn-ghost" href="/stays/${h.slug}/">View home</a>
    </div>
  </div>
</article>`;
  };
  const body = `
<section class="a-hero">
  <div class="a-hero-media">${img(heroP, `${featured[0].name}, ${featured[0].area}`, { eager: true })}</div>
  <div class="hero-shade"></div>
  <div class="wrap a-hero-inner">
    <p class="eyebrow light">${esc(a.eyebrow)}</p>
    <h1>${esc(a.h1)}</h1>
    <p class="hero-sub">${esc(a.lead)}</p>
    <div class="cta-actions"><a class="btn btn-gold" href="#request">Send my dates</a><a class="btn btn-ghost light" href="#agencies">For staffing agencies</a></div>
  </div>
</section>

<section class="section" id="hospitals" aria-labelledby="hosp-h"><div class="wrap">
  <div class="section-head"><div><p class="eyebrow">Your commute</p><h2 id="hosp-h">Start with your hospital.</h2></div>
  <p class="muted">Typical drive times outside rush hour. Allow longer at busy times.</p></div>
  <div class="hc-hospitals">${healthcare.hospitals.map((x) => `<div class="hc-hospital"><h3>${esc(x.name)}</h3><ul class="nearby">${x.homes.map(([slug, min]) => { const h = homeBy(slug); return `<li><a class="textlink" href="/stays/${slug}/">${esc(h.name)}</a><span class="muted">${min} min drive</span></li>`; }).join("")}</ul></div>`).join("")}</div>
  <p class="muted small">Working somewhere else? <a class="textlink" href="#request">Tell us where</a> and we will check the drive for you. 404 Stays is independent and is not affiliated with these hospitals.</p>
</div></section>

<section class="section ivory" id="homes" aria-labelledby="homes-h"><div class="wrap">
  <div class="section-head"><div><p class="eyebrow">Homes by the month</p><h2 id="homes-h">What a month costs.</h2></div>
  <p class="muted">Estimates include cleaning, the 20% monthly saving and 10% off for booking direct. You see the exact total for your dates before you pay.</p></div>
  <div class="cards cards-2">${featured.map(homeCard).join("")}</div>
</div></section>

<section class="section"><div class="wrap">
  <div class="pillars">${a.points.map(([t, d]) => `<div><h2 class="h3">${esc(t)}</h2><p>${esc(d)}</p></div>`).join("")}</div>
</div></section>

<section class="section ivory" id="request" aria-labelledby="req-h"><div class="wrap enquire-grid">
  <div>
    <p class="eyebrow">Nurses & healthcare professionals</p>
    <h2 id="req-h">Tell us about your assignment.</h2>
    <p>Send your hospital, dates and budget. Our reservations team replies with homes that fit and clear pricing.</p>
    <ul class="contact-lines">
      <li><span class="muted">Call or text</span> <a href="tel:${site.phoneHref}">${esc(site.phone)}</a></li>
      <li><span class="muted">Email</span> <a href="mailto:${site.email}">${esc(site.email)}</a></li>
    </ul>
  </div>
  ${healthcareForm("nurse")}
</div></section>

<section class="section" id="agencies" aria-labelledby="ag-h"><div class="wrap enquire-grid">
  <div>
    <p class="eyebrow">Staffing agencies & hospitals</p>
    <h2 id="ag-h">Placing staff in Atlanta?</h2>
    <p>Send one request for the whole group. We come back with options, monthly pricing and one contact for every stay.</p>
    <ul class="hc-list">
      <li>One-bedroom Midtown apartments, or three and four-bedroom houses to share</li>
      <li>Pay by company card, or ask for a payment link for your accounts team</li>
      <li>Extensions and date changes handled by the same team</li>
    </ul>
  </div>
  ${healthcareForm("agency")}
</div></section>
${faqBlock(a.faqs)}`;
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: a.faqs.map(([q, t]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: t } })) };
  const svc = { "@context": "https://schema.org", "@type": "Service", name: "Travel nurse and healthcare housing in Atlanta", serviceType: a.nav, provider: { "@type": "LodgingBusiness", name: "404 Stays", url: site.origin }, areaServed: { "@type": "City", name: "Atlanta" }, description: a.description };
  return layout({ path: `/${a.slug}/`, title: a.title, description: a.description, image: heroP?.src, body, bodyClass: "page-audience page-healthcare", jsonLd: [svc, faqLd] });
}

// ---------- simple pages ----------
function contactPage() {
  const body = `<section class="section page-top"><div class="wrap enquire-grid">
  <div>
    <p class="eyebrow">Contact</p>
    <h1>Talk to our reservations team.</h1>
    <p>For bookings, extended stays, corporate housing and insurance relocations, send an enquiry or reach us directly.</p>
    <ul class="contact-lines">
      <li><span class="muted">Call or text</span> <a href="tel:${site.phoneHref}">${esc(site.phone)}</a></li>
      <li><span class="muted">Email</span> <a href="mailto:${site.email}">${esc(site.email)}</a></li>
      <li><span class="muted">Area</span> ${esc(site.city)}</li>
    </ul>
    <p class="muted small">Ready to book? Choose a residence and reserve online for live availability and pricing.</p>
  </div>
  ${enquiryForm({ type: "stay", heading: "", lead: "" })}
</div></section>`;
  return layout({ path: "/contact/", title: "Contact 404 Stays | Atlanta Furnished Homes", description: "Contact the 404 Stays reservations team for bookings, extended stays, corporate housing and insurance relocations in Atlanta.", body });
}

function policiesPage() {
  const body = `<section class="section page-top"><div class="wrap narrow prose">
  <p class="eyebrow">Booking policies</p><h1>Booking policies</h1>
  <h2 class="h3">Minimum stay</h2><p>${site.minNights} nights.</p>
  <h2 class="h3">Payment</h2><p>${esc(site.depositNote)} Payments are processed securely by Stripe on our booking system.</p>
  <h2 class="h3">Discounts</h2><p>Stays of 7 nights or more receive 10% off the nightly rate, and stays of 28 nights or more receive 20% off. Booking direct takes a further ${site.directDiscountPercent}% off. Every discount is shown on your quote before you pay.</p>
  <h2 class="h3">Cancellation</h2><p>${esc(site.cancellation)}</p>
  <h2 class="h3">Check-in and check-out</h2><p>Check-in from 3:00 PM, check-out by 11:00 AM. Keyless self check-in.</p>
  <h2 class="h3">House rules</h2><p>${site.houseRules.join(". ")}.</p>
  <p class="muted">The terms shown at checkout apply to your booking. Questions? Email <a href="mailto:${site.email}">${site.email}</a>.</p>
</div></section>`;
  return layout({ path: "/booking-policies/", title: "Booking Policies | 404 Stays", description: "Minimum stay, payment, cancellation and house rules for 404 Stays residences in Atlanta.", body });
}

function privacyPage() {
  const body = `<section class="section page-top"><div class="wrap narrow prose">
  <p class="eyebrow">Privacy</p><h1>Privacy policy</h1>
  <p>404 Stays respects your privacy. This page explains what we collect on this website and why.</p>
  <h2 class="h3">Enquiries</h2><p>When you send an enquiry we collect the details you enter (such as your name, company, email, telephone, dates and requirements) to reply to you and arrange your stay. We keep enquiries in our reservations system. If you tick the optional box allowing it, we may share your request with a partner host or a licensed broker who can help with housing, and we may receive a fee if you book with them. We do not share your request with them without that permission.</p>
  <h2 class="h3">Bookings</h2><p>Reservations are completed on our secure booking system. Card payments are handled by Stripe; we never see or store full card numbers.</p>
  <h2 class="h3">Cookies and analytics</h2><p>Essential cookies keep the site working. With your consent we use analytics and advertising cookies (Google Analytics, Google Ads and Meta) to measure visits and improve our ads. You can change your choice at any time using “Cookie settings” in the footer.</p>
  <h2 class="h3">Your choices</h2><p>To access, correct or delete your information, email <a href="mailto:${site.email}">${site.email}</a>.</p>
</div></section>`;
  return layout({ path: "/privacy/", title: "Privacy Policy | 404 Stays", description: "How 404 Stays collects and uses information on this website.", body });
}

function notFoundPage() {
  const body = `<section class="section page-top"><div class="wrap narrow center">
  <p class="eyebrow">Page not found</p><h1>This page has checked out.</h1>
  <p>The page you are looking for has moved or no longer exists.</p>
  <div class="cta-actions center"><a class="btn" href="/">Back to the homepage</a><a class="btn btn-ghost" href="/#stays">View residences</a></div>
</div></section>`;
  return layout({ path: "/404.html", title: "Page not found | 404 Stays", description: "The page you are looking for has moved. Explore furnished homes and apartments across Atlanta with 404 Stays.", body, noindex: true });
}

// ---------- build ----------
for (const dir of readdirSync(PUB)) {
  if (dir === "photos") continue; // photos are managed by the import script
  rmSync(join(PUB, dir), { recursive: true, force: true });
}
write("index.html", homePage());
for (const h of homes) write(`stays/${h.slug}/index.html`, propertyPage(h));
for (const a of audiences) write(`${a.slug}/index.html`, a.template === "healthcare" ? healthcarePage(a) : audiencePage(a));
write("contact/index.html", contactPage());
write("booking-policies/index.html", policiesPage());
write("privacy/index.html", privacyPage());
write("404.html", notFoundPage());
mkdirSync(join(PUB, "assets"), { recursive: true });
copyFileSync(join(ROOT, "src/styles.css"), join(PUB, "assets/styles.css"));
copyFileSync(join(ROOT, "src/app.js"), join(PUB, "assets/app.js"));
{
  // The chat widget carries its own styles (with the brand colours filled in)
  // so it can be embedded on the booking-engine and property sites too.
  const css = readFileSync(join(ROOT, "src/styles.css"), "utf8");
  const vars = Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const chatCss = css.slice(css.indexOf("/* concierge chat")).replace(/var\(--([a-z0-9-]+)\)/g, (m, k) => vars[k] ?? m)
    .replace(/\n\s*/g, "").replace(/\/\*[^*]*\*\//g, "");
  const scoped = `.cc-panel,.cc-launch,.cc-tease{font-family:${vars.sans};box-sizing:border-box}.cc-panel *,.cc-panel *::before,.cc-panel *::after{box-sizing:border-box}.cc-panel p{margin:0}.cc-panel .sr,.cc-panel .hp{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}` + chatCss;
  writeFileSync(join(PUB, "assets/chat.js"), readFileSync(join(ROOT, "src/chat.js"), "utf8").replace('"/*CHAT_CSS*/"', JSON.stringify(scoped)));
}
copyFileSync(join(ROOT, "src/favicon.svg"), join(PUB, "favicon.svg"));

const indexable = pages.filter((p) => !p.noindex);
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map((p) => `  <url><loc>${site.origin}${p.path}</loc></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site.origin}/sitemap.xml\n`);
// Old file names from the first version of the site keep working.
const redirects = [
  ...homes.map((h) => [`/${h.slug}.html`, `/stays/${h.slug}/`]),
  ["/index.html", "/"],
  ["/corporate-housing.html", "/corporate-housing/"],
  ["/insurance-housing.html", "/insurance-housing/"],
  ["/extended-stays.html", "/extended-stays/"],
  ["/film-housing.html", "/film-production-housing/"],
  ["/stays", "/#stays"],
  // Pages from the old booking-engine version of 404stays.com.
  ["/stays/moores-mill-house", "/stays/woodlands-retreat/"],
  ["/stays/modern-midtown-flat-piedmont-park", "/stays/piedmont-park-place/"],
  ["/stays/midtown-1br-piedmont-park-free-parking", "/stays/midtown-park-suite/"],
  ["/corporate", "/corporate-housing/"],
  ["/nurses", "/healthcare-housing/"],
  ["/travel-nurses", "/healthcare-housing/"],
  ["/healthcare", "/healthcare-housing/"],
  ["/insurance-relocations", "/insurance-housing/"],
  ["/contractors", "/contractor-housing/"],
  ["/groups", "/corporate-housing/"],
  ["/long-term-lets", "/monthly-furnished-rentals/"],
  ["/long-term-lets/*", "/monthly-furnished-rentals/"],
  ["/guides", "/"],
  ["/guides/*", "/"],
  ["/locations/*", "/#stays"],
  ["/faq", "/#faq-h"],
  ["/cancellation-policy", "/booking-policies/"],
  ["/terms", "/booking-policies/"],
  ["/privacy-policy", "/privacy/"],
];
write("_redirects", redirects.map(([from, to]) => `${from} ${to} 301`).join("\n") + "\n");
write("_headers", `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Frame-Options: SAMEORIGIN\n/photos/*\n  Cache-Control: public, max-age=2592000\n/assets/*\n  Cache-Control: public, max-age=3600\n`);
console.log(`Built ${pages.length} pages for ${homes.length} homes.`);
if (!existsSync(join(PUB, "photos"))) console.warn("Warning: public/photos is missing. Run scripts/import_photos.py.");
