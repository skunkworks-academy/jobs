// Public directory URL and export validation. The page never trusts arbitrary JSON URLs.
const allowedCategories = new Set(["South Africa", "Global", "Remote", "Freelance", "Recruitment Agency", "Agency / NGO", "Job Board"]);
const text = (value, max) => typeof value === "string" && value.trim().length > 0
  && value.trim().length <= max && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : null;
export function publicHttpsUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")
      || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host)
      || /^(?:localhost|127\.|10\.|192\.168\.)/.test(host)
      || /\.(?:localhost|local|internal|test|invalid|example|onion)$/.test(host)) return null;
    return url.href;
  } catch { return null; }
}
export function normaliseSites(input) {
  if (!Array.isArray(input)) throw new Error("Directory must be a JSON array.");
  const unique = new Map();
  let rejected = 0, duplicates = 0;
  for (const raw of input) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { rejected++; continue; }
    const name = text(raw.name, 120);
    const url = publicHttpsUrl(raw.url);
    const region = text(raw.region, 90);
    const category = raw.category == null ? undefined : text(raw.category, 70);
    if (!name || !url || !region || (category && !allowedCategories.has(category))
      || (raw.category != null && !category)) { rejected++; continue; }
    const site = { name, url, region, ...(category ? { category } : {}) };
    const key = url.replace(/\/$/, "").toLowerCase();
    if (unique.has(key)) {
      duplicates++;
      // Prefer explicitly classified entries over unclassified or region-only duplicates.
      const previous = unique.get(key);
      if ((!previous.category || previous.category === "South Africa" || previous.category === "Global")
          && site.category && site.category !== "South Africa" && site.category !== "Global") {
        unique.set(key, { ...site, name: previous.name });
      }
    } else unique.set(key, site);
  }
  return { sites: [...unique.values()], rejected, duplicates };
}
/** Spreadsheet viewers can treat CSV fields as formulas even when quoted. */
export function csvCell(value) {
  const original = String(value ?? "");
  const guarded = /^[\s\u0000-\u001f]*[=+\-@]/.test(original) || /^[\t\r\n]/.test(original)
    ? "'" + original : original;
  return '"' + guarded.replaceAll('"', '""') + '"';
}
