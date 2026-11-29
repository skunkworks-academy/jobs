// Shared, dependency-free policy. Metadata is an attestation, not authentication.
export const pendingReviewer = "ai-precheck-not-human-approved";
export const checks = ["sourceConfirmed", "applicationConfirmed", "closingConfirmed", "noPlacementFee", "privacyConfirmed"];
const required = ["id", "title", "employer", "location", "applyUrl", "sourceUrl", "reviewedAt", "reviewedBy", "expiresAt"];
const allowed = new Set([...required, "workMode", "closesAt", "approval"]);
const day = 86400000;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonempty = value => typeof value === "string" && value.trim() === value && value.length > 0;
export function date(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}
export function expiry(item) {
  const end = date(item.expiresAt);
  if (item.closesAt === undefined) return end + day - 1;
  if (typeof item.closesAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(item.closesAt)) return NaN;
  const exact = Date.parse(item.closesAt);
  return Number.isFinite(exact) && new Date(exact).toISOString().replace(".000Z", "Z") === item.closesAt
    && item.closesAt.slice(0, 10) === item.expiresAt ? exact : NaN;
}
export function validHttps(link) {
  if (!nonempty(link)) return false;
  try {
    const u = new URL(link);
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    return u.protocol === "https:" && !u.username && !u.password && (!u.port || u.port === "443")
      && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) && /[a-z]/.test(host.split(".").at(-1))
      && !/\.(?:local|localhost|internal|test|invalid|example|onion)$/.test(host)
      && !["example.com","example.net","example.org"].some(x => host === x || host.endsWith("." + x));
  } catch { return false; }
}
export function reviewerHandle(value) {
  return nonempty(value) && /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(value)
    && !value.includes("--") && !/(?:^|[-_])(?:ai|bot|automation|pending|unknown|unapproved|placeholder|system|test)(?:[-_]|$)/i.test(value)
    && !/(?:bot|automation)$/i.test(value) && !["reviewer","academy-editor","admin"].includes(value.toLowerCase());
}
export function errors(item, { mode = "publish", now = Date.now(), allowInactive = false } = {}) {
  const result = [];
  if (!object(item)) return ["record must be an object"];
  for (const field of required) if (!nonempty(item[field])) result.push(field + " is mandatory");
  for (const field of Object.keys(item)) if (!allowed.has(field)) result.push("unexpected field: " + field);
  if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(item.id ?? "")) result.push("invalid id");
  for (const field of ["applyUrl","sourceUrl"]) if (!validHttps(item[field])) result.push(field + " must be a public HTTPS URL");
  if (item.workMode !== undefined && !["Remote","Hybrid","Onsite"].includes(item.workMode)) result.push("invalid workMode");
  const reviewed = date(item.reviewedAt), end = expiry(item);
  if (!Number.isFinite(reviewed) || reviewed > now) result.push("invalid or future review date");
  else if (!allowInactive && now - reviewed > 30 * day) result.push("review is older than 30 days");
  if (!Number.isFinite(end) || end < reviewed) result.push("invalid closing date/time");
  else if (!allowInactive && end < now) result.push("expired vacancy");
  if (mode === "candidate") {
    if (item.reviewedBy !== pendingReviewer || item.approval !== undefined) result.push("candidate must be explicitly pending and have no approval");
  } else if (mode === "publish") {
    if (!reviewerHandle(item.reviewedBy)) result.push("named human reviewer handle required");
    const a = item.approval;
    if (!object(a) || a.status !== "approved" || !["employer","authorised-recruiter"].includes(a.sourceType)
        || checks.some(k => a[k] !== true)
        || Object.keys(a).some(k => !["status","sourceType",...checks].includes(k))) result.push("complete human approval attestation required");
  } else result.push("unknown validation mode");
  return result;
}
export function feedErrors(data, options = {}) {
  if (!Array.isArray(data)) return ["vacancies must be an array"];
  const issues = [], ids = new Set(), roles = new Set();
  for (const [i,item] of data.entries()) {
    const label = "record " + (i+1);
    for (const error of errors(item, options)) issues.push(label + ": " + error);
    if (!object(item)) continue;
    if (ids.has(item.id)) issues.push(label + ": duplicate id");
    ids.add(item.id);
    const role = JSON.stringify(["employer","title","location"].map(k => String(item[k] ?? "").trim().toLowerCase().replace(/\s+/g," ")));
    if (roles.has(role)) issues.push(label + ": duplicate employer/title/location");
    roles.add(role);
  }
  return issues;
}
export function currentEntries(data, now = Date.now()) {
  if (feedErrors(data,{now,allowInactive:true}).length) throw new Error("Invalid approved feed");
  return data.filter(item => errors(item,{now}).length === 0);
}
