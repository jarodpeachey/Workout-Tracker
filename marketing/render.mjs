// Re-renders marketing/kit/kit.html into marketing/out (+ public/og.png and the app icons).
// Needs Chrome and puppeteer-core:  npm i --no-save puppeteer-core && node marketing/render.mjs .
// Edit CHROME below if Chrome lives elsewhere.
import puppeteer from "puppeteer-core";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const ROOT = path.resolve(process.argv[2] || ".");
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = path.join(ROOT, "marketing", "out");
fs.mkdirSync(OUT, { recursive: true });
const url = pathToFileURL(path.join(ROOT, "marketing", "kit", "kit.html")).href;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();

const open = async (dpr) => {
  await page.setViewport({ width: 1300, height: 1000, deviceScaleFactor: dpr });
  await page.goto(url, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);
};
const shoot = async (name, file, opts = {}) => {
  const el = await page.$(`[data-name="${name}"]`);
  await el.screenshot({ path: file, ...opts });
  console.log("wrote", path.relative(ROOT, file));
};

await open(1);
const names = await page.$$eval(".piece", (els) => els.map((e) => e.dataset.name));
for (const n of names) {
  if (n === "icon" || n === "splash") continue;
  await shoot(n, path.join(OUT, `${n}.png`));
}
// Link preview also goes to public/
await shoot("og", path.join(ROOT, "public", "og.png"));

// App icons at each size from the 512 piece
for (const [size, file] of [
  [512, "icon-512.png"],
  [192, "icon-192.png"],
  [180, "apple-touch-icon.png"],
  [32, "favicon-32.png"],
]) {
  await open(size / 512);
  await shoot("icon", path.join(ROOT, "public", file));
}
// iOS app icon (1024, no transparency) and launch screen (2732, 3 copies the asset catalog expects)
const IOS = path.join(ROOT, "native", "ios", "App", "App", "Assets.xcassets");
if (fs.existsSync(IOS)) {
  await open(2);
  await shoot("icon", path.join(IOS, "AppIcon.appiconset", "AppIcon-512@2x.png"));
  for (const name of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) await shoot("splash", path.join(IOS, "Splash.imageset", name));
}
await browser.close();
