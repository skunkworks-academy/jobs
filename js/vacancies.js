/* Approved vacancies only; fail closed using the shared policy. */
import { currentEntries } from "./vacancy-policy.mjs";
const feed = "public/verified-vacancies.json";
const list = document.getElementById("verifiedVacancies");
const summary = document.getElementById("verifiedVacanciesStatus");

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
async function loadVacancies() {
  if (!list || !summary) return;
  try {
    const response = await fetch(feed, { cache: "no-store" });
    if (!response.ok) throw new Error("Feed request failed");
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("Invalid vacancy feed");
    const entries = currentEntries(data).slice(0, 24);
    summary.textContent = entries.length
      ? entries.length + " recently reviewed opportunit" + (entries.length === 1 ? "y" : "ies") + ". Verify the vacancy again on the employer's site before applying."
      : "No current verified vacancies have been published yet. You can still browse the job-platform directory below.";
    list.replaceChildren();
    for (const item of entries) {
      const card = element("article", "", "vacancy-card");
      const title = element("h3", item.title);
      const detail = element("p", item.employer + " · " + item.location + (item.workMode ? " · " + item.workMode : ""));
      const reviewed = element("p", "Source checked " + item.reviewedAt + ". Listed until " + (item.closesAt ? item.closesAt.replace("T", " ").replace("Z", " UTC") : item.expiresAt) + ".", "vacancy-meta");
      const apply = element("a", "View employer vacancy ↗", "button");
      apply.href = item.applyUrl; apply.target = "_blank"; apply.rel = "noopener noreferrer";
      card.append(title, detail, reviewed, apply);
      list.appendChild(card);
    }
  } catch {
    summary.textContent = "Verified vacancies are temporarily unavailable. Browse the job-platform directory below.";
    list.replaceChildren();
  }
}
void loadVacancies();
