import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.JOBS_TEST_ORIGIN || "http://127.0.0.1:4173";
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  for (const [width, colorScheme] of [[360, "light"], [1280, "dark"]]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme });
    await page.goto(base);
    await page.getByRole("link", { name: "Open the jobs portal" }).click();
    assert.equal(new URL(page.url()).pathname, "/workspace/");
    assert.equal(await page.getByRole("link", { name: "Sign in to Academy Jobs" }).getAttribute("href"), "https://portal.skunkworksacademy.com/?workspace=jobs");
    assert.equal(await page.locator(".jobs-pay a").count(), 5);
    assert.equal(await page.locator("#career-tools .jobs-links a").count(), 4);
    assert.equal(await page.locator("main input, main textarea").count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.close();
  }
  console.log("Jobs sign-in entry, career services and responsive layouts passed.");
} finally {
  await browser.close();
}
