import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL || "https://music.blueni.dpdns.org";
const routes = [
  "home",
  "discover",
  "daily",
  "toplist",
  "parse?tab=single",
  "parse?tab=playlist",
  "search?q=%E5%91%A8%E6%9D%B0%E4%BC%A6&type=1",
  "search?q=%E5%91%A8%E6%9D%B0%E4%BC%A6&type=1000",
  "search",
  "playlist/24381616",
  "artist/6452",
  "album/32311",
  "mv/10930186",
  "liked",
  "recent",
  "favorites",
  "cloud",
  "queue",
  "profile",
  "settings",
  "fm",
  "heart",
  "api",
  "user/7908175689"
];

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox", "--window-size=1600,1000"]
});
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1000 });
const errors = [];
page.on("pageerror", (error) => errors.push(`PAGEERROR ${error.message}`));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`CONSOLE ${message.text()}`);
});

for (const route of routes) {
  const before = errors.length;
  await page.goto(`${BASE}/#/${route}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await new Promise((resolve) => setTimeout(resolve, 6500));
  const info = await page.evaluate(() => ({
    text: document.querySelector("#page")?.innerText?.length || 0,
    h1: document.querySelector("#page h1")?.textContent || "",
    title: document.title
  }));
  const newErrors = errors.slice(before);
  console.log(
    `${route.padEnd(42)} text=${String(info.text).padStart(5)} h1=${info.h1.slice(0, 24)} ${
      newErrors.length ? "ERRORS: " + newErrors.join(" | ").slice(0, 180) : "ok"
    }`
  );
}
console.log("TOTAL ERRORS", errors.length);
await browser.close();
