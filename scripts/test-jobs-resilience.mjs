import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin = process.env.JOBS_TEST_ORIGIN || "http://127.0.0.1:4173";
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 820 }, acceptDownloads: true });
  const fixture = [
    { name: "Remote Work", url: "https://remote.company.org/jobs", region: "Global", category: "Remote" },
    { name: "Duplicate", url: "https://remote.company.org/jobs", region: "Global" },
    { name: "Unsafe", url: "javascript:alert(1)", region: "Global" },
    { name: "Local Jobs", url: "https://jobs.company.org", region: "South Africa" }
  ];
  let attempt = 0;
  await page.route("**/public/jobsites.json", route => {
    attempt++;
    if (attempt === 1) void route.abort();
    else void route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixture) });
  });
  await page.goto(origin + "/", { waitUntil: "domcontentloaded" });
  await page.locator("#directoryError:not([hidden])").waitFor();
  assert.match(await page.locator("#resultSummary").innerText(), /unavailable/i);
  assert.equal(await page.locator("#cards article").count(), 0);
  await page.locator("#retryDirectory").click();
  await page.waitForFunction(() => document.querySelectorAll("#cards article").length === 2);
  assert.equal(await page.locator("#siteCount").innerText(), "2");
  assert.match(await page.locator("#directoryQualityNote").innerText(), /duplicate|excluded/);
  assert.equal(await page.locator("#directoryError").isHidden(), true);
  const links = await page.locator("#cards .visit-btn").evaluateAll(nodes => nodes.map(x => ({
    href: x.getAttribute("href"), rel: x.getAttribute("rel")
  })));
  assert.ok(links.every(x => x.href?.startsWith("https://") && x.rel.includes("noopener") && x.rel.includes("noreferrer")));
  const download = page.waitForEvent("download");
  await page.locator("#csvBtn").click();
  const file = await download;
  assert.match(file.suggestedFilename(), /job-platforms\.csv$/);
  await page.close();

  const bookmarked = await browser.newPage();
  await bookmarked.route("**/public/jobsites.json", route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify(fixture)
  }));
  await bookmarked.goto(origin + "/?q=remote", { waitUntil: "domcontentloaded" });
  await bookmarked.waitForFunction(() => document.querySelectorAll("#cards article").length === 1);
  assert.equal(await bookmarked.locator("#search").inputValue(), "remote");
  assert.equal(await bookmarked.locator("#cards article").count(), 1);
  await bookmarked.close();

  const current = Date.parse("2026-11-29T10:00:00Z");
  const fresh = {
    id: "synthetic-role", title: "Synthetic Cloud Role", employer: "Synthetic Ltd", location: "South Africa",
    applyUrl: "https://careers.synthetic-company.com/job/1", sourceUrl: "https://careers.synthetic-company.com/job/1",
    reviewedAt: "2026-11-28", reviewedBy: "qa-human", expiresAt: "2026-11-29",
    closesAt: "2026-11-29T10:00:30Z",
    approval: { status: "approved", sourceType: "employer", sourceConfirmed: true, applicationConfirmed: true,
      closingConfirmed: true, noPlacementFee: true, privacyConfirmed: true }
  };
  const vacancyPage = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  await vacancyPage.addInitScript(time => { window.__nowForTest = time; Date.now = () => window.__nowForTest; }, current);
  await vacancyPage.route("**/public/verified-vacancies.json", route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify([fresh])
  }));
  await vacancyPage.goto(origin + "/", { waitUntil: "domcontentloaded" });
  await vacancyPage.waitForFunction(() => document.querySelectorAll(".vacancy-card").length === 1);
  await vacancyPage.locator(".vacancy-card .button").focus();
  const refreshed = vacancyPage.waitForResponse(response => response.url().includes("/public/verified-vacancies.json"));
  await vacancyPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await refreshed;
  await vacancyPage.waitForTimeout(150);
  assert.equal(await vacancyPage.evaluate(() => document.activeElement?.matches(".vacancy-card .button")), true,
    "Unchanged listing refresh must preserve keyboard focus");
  await vacancyPage.evaluate(() => {
    window.__nowForTest += 60000;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await vacancyPage.waitForFunction(() => document.querySelectorAll(".vacancy-card").length === 0);
  assert.match(await vacancyPage.locator("#verifiedVacanciesStatus").innerText(), /No current verified vacancies/);
  await vacancyPage.close();
  console.log("Jobs directory retry, deep-linked search, safe links, CSV, focus and expiry refresh tests passed.");
} finally { await browser.close(); }
