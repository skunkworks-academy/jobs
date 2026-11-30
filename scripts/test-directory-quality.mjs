import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvCell, normaliseSites, publicHttpsUrl } from "../js/directory-policy.mjs";

test("production directory keeps safe unique links and accurately reports duplicates", () => {
  const source = JSON.parse(readFileSync(new URL("../public/jobsites.json", import.meta.url), "utf8"));
  const result = normaliseSites(source);
  assert.ok(source.length > 100);
  assert.ok(result.sites.length >= 150);
  assert.ok(result.duplicates > 0);
  assert.equal(result.rejected, 0);
  assert.equal(result.sites.length + result.duplicates, source.length);
  assert.equal(new Set(result.sites.map(x => x.url.toLowerCase().replace(/\/$/, ""))).size, result.sites.length);
});
test("unknown protocols and private endpoints cannot become clickable directory links", () => {
  for (const link of ["javascript:alert(1)", "http://jobs.example.org", "https://admin:password@example.org",
    "https://localhost/", "https://127.0.0.1", "https://private.internal", "data:text/html,hello"]) {
    assert.equal(publicHttpsUrl(link), null, link);
  }
  const result = normaliseSites([{ name: "Safe", url: "https://example.org/jobs", region: "Global" },
    { name: "Bad", url: "javascript:alert(1)", region: "Global" },
    { name: "Safe duplicate", url: "https://example.org/jobs", region: "Global", category: "Remote" }]);
  assert.equal(result.rejected, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.sites.length, 1);
  assert.equal(result.sites[0].category, "Remote");
});
test("spreadsheet cells cannot execute formula prefixes", () => {
  for (const payload of ["=HYPERLINK(1,2)", "+SUM(A1)", "-1+2", "@foo", " \t=CMD(1)"]) {
    assert.ok(csvCell(payload).startsWith(String.fromCharCode(34, 39)), "Unsafe formula prefix was not escaped: " + payload);
  }
  assert.equal(csvCell('PNet "careers"'), '"PNet ""careers"""');
  assert.equal(csvCell("PNet"), '"PNet"');
});
