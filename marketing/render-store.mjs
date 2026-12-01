// Renders marketing/app-store/screens.html into App Store screenshots
// (iPhone 6.9": 1320 x 2868) in marketing/app-store/out.
// Needs Chrome and puppeteer-core:  npm i --no-save puppeteer-core && node marketing/render-store.mjs .
import puppeteer from "puppeteer-core";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const ROOT = path.resolve(process.argv[2] || ".");
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = path.join(ROOT, "marketing", "app-store", "out");
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1000, height: 1000, deviceScaleFactor: 3 });
await page.goto(pathToFileURL(path.join(ROOT, "marketing", "app-store", "screens.html")).href, { waitUntil: "networkidle0" });
await page.evaluate(() => document.fonts.ready);
for (const el of await page.$$(".shot")) {
  const name = await el.evaluate((e) => e.dataset.name);
  const file = path.join(OUT, `${name}.png`);
  await el.screenshot({ path: file });
  console.log("wrote", path.relative(ROOT, file));
}
await browser.close();
