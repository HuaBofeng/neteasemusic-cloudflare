import puppeteer from "puppeteer-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "https://music.blueni.dpdns.org";
const OUT =
  process.env.SCREENSHOT_DIR ||
  new URL("../docs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox", "--window-size=1600,1000", "--autoplay-policy=no-user-gesture-required"]
});
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function go(hash, wait = 4500) {
  await page.goto(`${BASE}/#/${hash}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await sleep(wait);
}

await go("home", 6500);
await page.waitForSelector(".song-row");
await page.screenshot({ path: `${OUT}/home.png` });

await go("search?q=%E5%91%A8%E6%9D%B0%E4%BC%A6&type=1", 4000);
await page.screenshot({ path: `${OUT}/search.png` });

await go("playlist/24381616", 6500);
await page.screenshot({ path: `${OUT}/playlist.png` });

await go("parse?tab=single&id=1901371647&auto=1", 8000);
await page.screenshot({ path: `${OUT}/parse-result.png` });

await go("cloud", 7000);
await page.screenshot({ path: `${OUT}/cloud.png` });

await go("api", 4500);
await page.screenshot({ path: `${OUT}/api.png` });

await go("fm", 6500);
await page.screenshot({ path: `${OUT}/fm.png` });

await go("home", 5000);
await page.waitForSelector(".song-row");
await page.$eval('.song-row[data-index="0"] .row-more', (element) => element.click());
await sleep(400);
await page.$eval('[data-context-action="details"]', (element) => element.click());
await sleep(700);
await page.screenshot({ path: `${OUT}/song-detail.png` });
await page.keyboard.press("Escape");
await page.evaluate(() => document.querySelectorAll(".app-modal").forEach((modal) => (modal.hidden = true)));
await sleep(400);

await page.$eval("#topUser", (element) => element.click());
await sleep(300);
await page.$eval("#switchAccountBtn", (element) => element.click());
await sleep(3000);
await page.screenshot({ path: `${OUT}/login.png` });
await page.keyboard.press("Escape");
await sleep(400);

await go("home", 5000);
await page.waitForSelector(".song-row");
await page.evaluate(() => document.querySelectorAll(".app-modal").forEach((modal) => (modal.hidden = true)));
await page.$eval('.song-row[data-index="0"]', (element) => element.click());
await sleep(4500);
await page.$eval("#lyricsBtn", (element) => element.click());
await sleep(3500);
console.log("now playing visible", await page.$eval("#nowPlaying", (element) => !element.hidden));
await page.screenshot({ path: `${OUT}/now-playing.png` });

await page.keyboard.press("Escape");
await sleep(500);
await page.evaluate(() => document.querySelectorAll(".app-modal").forEach((modal) => (modal.hidden = true)));
await page.$eval('.song-row[data-index="0"] .row-more', (element) => element.click());
await sleep(300);
await page.$eval('[data-context-action="download"]', (element) => element.click());
await sleep(700);
await page.screenshot({ path: `${OUT}/download.png` });
await page.keyboard.press("Escape");
await sleep(300);
await page.evaluate(() => document.querySelectorAll(".app-modal").forEach((modal) => (modal.hidden = true)));

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true });
await go("home", 6500);
await page.screenshot({ path: `${OUT}/mobile.png` });
await page.$eval("#mobileMenuBtn", (element) => element.click());
await sleep(500);
await page.screenshot({ path: `${OUT}/mobile-menu.png` });
await page.$eval("[data-close-mobile-drawer]", (element) => element.click());
await sleep(300);
await page.$eval('.song-row[data-index="0"]', (element) => element.click()).catch(() => {});
await sleep(3000);
await page.screenshot({ path: `${OUT}/mobile-player.png` });
await page.evaluate(() => {
  const row = document.querySelector('.song-row[data-index="0"]');
  row?.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 195,
      clientY: 620
    })
  );
});
await sleep(600);
await page.screenshot({ path: `${OUT}/mobile-actions.png` });

await browser.close();
console.log("screenshots written to", OUT);
