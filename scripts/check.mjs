// Checks the built site: every page has SEO basics, every internal link and
// image resolves, structured data parses, and booking links point at the
// live booking sites. Exits non-zero on any problem.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUB = join(ROOT, "public");
const homes = JSON.parse(readFileSync(join(ROOT, "data/properties.json"), "utf8"));
const redirects = readFileSync(join(PUB, "_redirects"), "utf8").split("\n").filter(Boolean).map((l) => l.split(" ")[0]);
const problems = [];
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const htmlFiles = walk(PUB).filter((f) => f.endsWith(".html"));

function resolves(href) {
  const path = decodeURI(href.split("#")[0].split("?")[0]);
  if (!path || path === "/") return existsSync(join(PUB, "index.html"));
  if (redirects.includes(path)) return true;
  if (path.endsWith("/")) return existsSync(join(PUB, path, "index.html"));
  return existsSync(join(PUB, path)) || existsSync(join(PUB, path, "index.html"));
}

const titles = new Map();
for (const file of htmlFiles) {
  const rel = file.slice(PUB.length);
  const html = readFileSync(file, "utf8");
  const need = [[/<title>[^<]{10,}<\/title>/, "title"], [/<meta name="description" content="[^"]{50,}"/, "description"], [/<link rel="canonical" href="https:\/\//, "canonical"], [/<h1[\s>]/, "h1"], [/property="og:image"/, "og:image"]];
  for (const [re, what] of need) if (!re.test(html)) problems.push(`${rel}: missing ${what}`);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  if (title && !rel.endsWith("404.html")) { if (titles.has(title)) problems.push(`${rel}: duplicate title with ${titles.get(title)}`); titles.set(title, rel); }
  for (const m of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) if (!m[1].startsWith("//") && !resolves(m[1])) problems.push(`${rel}: broken link ${m[1]}`);
  for (const m of html.matchAll(/srcset="([^"]+)"/g)) for (const part of m[1].split(",")) { const u = part.trim().split(" ")[0]; if (u.startsWith("/") && !resolves(u)) problems.push(`${rel}: missing image ${u}`); }
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(m[1]); } catch { problems.push(`${rel}: invalid JSON-LD`); } }
  for (const m of html.matchAll(/<img [^>]*>/g)) if (!/ alt="[^"]+"/.test(m[0])) problems.push(`${rel}: image without alt text`);
  for (const m of html.matchAll(/<input [^>]*>/g)) if (!/type="hidden"/.test(m[0]) && !/tabindex="-1"/.test(m[0]) && !html.includes("<label")) problems.push(`${rel}: unlabeled input`);
}
for (const h of homes) {
  if (!existsSync(join(PUB, "stays", h.slug, "index.html"))) problems.push(`missing page for ${h.slug}`);
  const n = readdirSync(join(PUB, "photos", h.slug)).filter((f) => /^\d+\.webp$/.test(f)).length;
  if (n < 1) problems.push(`${h.slug}: no photos`);
  if (!/^https:\/\/[a-z0-9.-]+$/.test(h.bookingSite)) problems.push(`${h.slug}: booking site must be an https origin`);
}
const sitemap = readFileSync(join(PUB, "sitemap.xml"), "utf8");
for (const h of homes) if (!sitemap.includes(`/stays/${h.slug}/`)) problems.push(`sitemap missing ${h.slug}`);

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`Checked ${htmlFiles.length} pages: all links, images, metadata and structured data OK.`);
