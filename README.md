# 404 Stays website

Static, data-driven site for 404 Stays, served by Cloudflare Workers (static assets + a small Worker for enquiries). No paid services, no runtime dependencies.

## How it fits together

- **Pages** are generated into `public/` by `scripts/build.mjs` from `data/`.
- **Bookings** are not taken here. "Reserve" hands the guest's dates and guest count to the live booking engine (the Lovable "404 Stays Direct" app) on each property's own domain, e.g. `https://woodlandsretreatatl.com/book?checkIn=…&checkOut=…&guests=…`. That engine owns availability, iCal sync, pricing, Stripe payments, confirmation emails and booking records, so there is one booking database and no double-booking risk.
- **Live availability and prices** on this site are read in the browser from the engine's public, read-only API (blocked dates, rates, price overrides, direct discount). The quote logic in `src/app.js` mirrors the engine's `computeQuote`.
- **Booking-engine paths** (`/admin`, `/r/…`, `/book…`, `/booking/…`, `/upgrade…`, `/reset-password`, `/business…`, `/api/public/…` incl. iCal feeds and the Stripe webhook, and engine `/assets/…`) are passed through by the Worker to `stays-404.lovable.app`, so 404stays.com can point here without breaking links the engine sends. Old engine page URLs 301 to the new pages (`scripts/build.mjs`).
- **Enquiries** post to `/api/enquiry` (`worker/index.js`), which saves them in the engine's `enquiries` table and forwards them to the 404 CRM (`404luxemanagement.com/api/public/stays-enquiry`) when the `STAYS_CRM_KEY` Worker secret is set.

- **Concierge chat** (`src/chat.js` widget, `worker/chat.js` endpoint `/api/chat`) runs on Cloudflare Workers AI (`ai` binding in `wrangler.jsonc`, model Llama 3.3 70B), so there is no API key or extra subscription. It answers from `data/`, checks live availability and exact totals in the booking engine (same quote rules as the site), gives one-tap booking links (`utm_medium=chat`), and opens a short enquiry form in the chat that posts to `/api/enquiry` with the chat transcript attached, so leads reach the engine and the 404 CRM like every other form. Open it from any link with `?chat=1`.

## Add a new home

1. Add an entry to `data/properties.json` (copy an existing one; `engine.propertyId` and `bookingSite` come from the booking engine).
2. Run the **Import property photography** workflow (Actions tab → Run workflow). It pulls every published photo for each home from the engine, optimizes them and rebuilds the site. For a professional set supplied directly, put files in `public/photos/<slug>/` and set `"photos": {"source": "local"}`.
3. Push. The **Build site** workflow regenerates `public/` and Cloudflare deploys automatically.

Curate photos per home with `photos.hero`, `photos.card` (photo numbers like `"03"`) and `photos.skip`.

## Commands

```
node scripts/build.mjs      # build public/
node scripts/check.mjs      # check links, images, metadata, structured data
python3 scripts/import_photos.py
npx wrangler deploy         # manual deploy (Cloudflare builds deploy on push)
```

## Settings to finish

- `STAYS_CRM_KEY` Worker secret (Cloudflare → Workers → 404-stays → Settings → Variables and secrets). Value: the `WEB_ENQUIRY_KEY` used by the 404 CRM. Without it, enquiries are still saved in the booking engine admin but no alert is sent.
- Analytics IDs in `data/site.json` (`ga4`, `googleAdsId`, `metaPixel`). Tags load only after visitor consent.

Repository is public: never commit secret keys, service-role keys or signed storage URLs. The engine publishable key in this repo is the public browser key and only reads public data.
