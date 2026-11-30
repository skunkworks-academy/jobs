/* Approved vacancies only. Revalidate expiry while the tab remains open. */
import { currentEntries } from "./vacancy-policy.mjs";
const feed = "public/verified-vacancies.json";
const list = document.getElementById("verifiedVacancies");
const summary = document.getElementById("verifiedVacanciesStatus");
let approvedData = [];
let requestGeneration = 0;
let renderedSignature = "";

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function renderCurrent() {
  if (!list || !summary) return;
  let entries;
  try { entries = currentEntries(approvedData, Date.now()).slice(0, 24); }
  catch {
    approvedData = [];
    renderedSignature = "";
    list.replaceChildren();
    summary.textContent = "The verified vacancy feed failed validation. Browse the job-platform directory instead.";
    return;
  }
  const signature = JSON.stringify(entries.map(item => [item.id, item.title, item.employer, item.location, item.workMode, item.applyUrl, item.reviewedAt, item.expiresAt, item.closesAt]));
  if (signature === renderedSignature) return; // Preserve keyboard focus on unchanged application links.
  renderedSignature = signature;
  summary.textContent = entries.length
    ? entries.length + " recently reviewed opportunit" + (entries.length === 1 ? "y" : "ies") + ". Confirm each vacancy on the employer website before applying."
    : "No current verified vacancies are published. Browse the job-platform directory below.";
  list.replaceChildren();
  for (const item of entries) {
    const card = element("article", "", "vacancy-card");
    card.append(
      element("h3", item.title),
      element("p", item.employer + " · " + item.location + (item.workMode ? " · " + item.workMode : "")),
      element("p", "Source checked " + item.reviewedAt + ". Listed until " +
        (item.closesAt ? item.closesAt.replace("T", " ").replace("Z", " UTC") : item.expiresAt) + ".", "vacancy-meta")
    );
    const apply = element("a", "View employer vacancy ↗", "button");
    apply.href = item.applyUrl;
    apply.target = "_blank";
    apply.rel = "noopener noreferrer";
    card.append(apply);
    list.append(card);
  }
}
async function loadVacancies() {
  if (!list || !summary) return;
  const current = ++requestGeneration;
  try {
    const response = await fetch(feed, { cache: "no-store" });
    if (!response.ok) throw new Error("Feed request failed.");
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("Invalid feed response.");
    currentEntries(data, Date.now()); // Validate entire feed before publishing any card.
    if (current !== requestGeneration) return;
    approvedData = data;
    renderCurrent();
  } catch {
    if (current !== requestGeneration) return;
    approvedData = [];
    renderedSignature = "";
    list.replaceChildren();
    summary.textContent = "Verified vacancies are temporarily unavailable. Browse the job-platform directory below.";
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void loadVacancies();
});
// Time passing never leaves a now-expired application link actionable.
window.setInterval(() => {
  if (document.visibilityState === "visible") renderCurrent();
}, 30000);
void loadVacancies();
