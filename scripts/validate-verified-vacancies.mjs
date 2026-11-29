import { readFileSync } from "node:fs";
import { feedErrors } from "../js/vacancy-policy.mjs";

const args = process.argv.slice(2);
const mode = args[0] === "--candidate" ? "candidate" : "publish";
const allowInactive = args[0] === "--allow-inactive";
if ((mode === "candidate" && args.length !== 2) || (mode === "publish" && args.length !== (allowInactive ? 1 : 0))) {
  console.error("Usage: node scripts/validate-verified-vacancies.mjs [--candidate /private/path.json | --allow-inactive]");
  process.exit(2);
}
try {
  const path = mode === "candidate" ? args[1] : new URL("../public/verified-vacancies.json", import.meta.url);
  const data = JSON.parse(readFileSync(path,"utf8"));
  const issues = feedErrors(data,{mode,allowInactive});
  if (issues.length) { console.error(issues.join("\n")); process.exitCode = 1; }
  else console.log("Validated " + data.length + " " + mode + " records" + (allowInactive ? " (inactive records permitted for deployment; hidden in browser)" : "") + "; structural checks only.");
} catch (error) {
  console.error("Vacancy validation failed: " + error.message);
  process.exitCode = 1;
}
