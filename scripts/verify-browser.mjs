import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}/`;
const OUT = "/opt/cursor/artifacts";
const SHOTS = new URL("../shots/", import.meta.url);

function waitForServer(url, child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("preview server did not start")), 20000);
    const tick = async () => {
      if (child.exitCode != null) {
        clearTimeout(timer);
        reject(new Error(`preview exited early with ${child.exitCode}`));
        return;
      }
      try {
        const res = await fetch(url);
        if (res.ok) {
          clearTimeout(timer);
          resolve();
          return;
        }
      } catch {
        /* not up yet */
      }
      setTimeout(tick, 200);
    };
    tick();
  });
}

async function shoot(page, name) {
  const file = `${OUT}/${name}.png`;
  await page.screenshot({ path: file, fullPage: false });
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, SHOTS)), fullPage: false });
  return file;
}

const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"],
  { stdio: ["ignore", "pipe", "pipe"] },
);
let previewLog = "";
preview.stdout.on("data", (chunk) => {
  previewLog += chunk.toString();
});
preview.stderr.on("data", (chunk) => {
  previewLog += chunk.toString();
});

const report = {
  ok: false,
  glb: null,
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  httpErrors: [],
  externalRequests: [],
  screenshots: [],
  meshes: null,
  viewports: {},
};

try {
  await mkdir(OUT, { recursive: true });
  await mkdir(SHOTS, { recursive: true });
  await waitForServer(BASE, preview);

  const browser = await chromium.launch({
    executablePath: "/usr/local/bin/google-chrome",
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });

  const viewports = [
    { name: "stage1-iphone12", width: 390, height: 844 },
    { name: "stage1-desktop", width: 1280, height: 800 },
  ];

  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
    const consoleErrors = [];
    const pageErrors = [];
    const failed = [];
    const httpErrors = [];
    const external = [];
    const glbResponses = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (error) => pageErrors.push(String(error)));
    page.on("requestfailed", (request) => {
      failed.push(`${request.failure()?.errorText || "failed"} ${request.url()}`);
    });
    page.on("response", (response) => {
      const url = response.url();
      if (response.status() >= 400) httpErrors.push(`${response.status()} ${url}`);
      if (url.includes("lungs.glb")) {
        glbResponses.push({ url, status: response.status() });
      }
      try {
        const host = new URL(url).host;
        const pageHost = new URL(BASE).host;
        if (host && host !== pageHost) external.push(url);
      } catch {
        /* ignore */
      }
    });

    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForSelector('#lungs-stage[data-model-state="ready"]', { timeout: 20000 });
    const skip = page.getByRole("button", { name: "דלג" });
    if (await skip.isVisible().catch(() => false)) {
      if (viewport.width === 390 && !report.screenshots.includes(`${OUT}/onboarding.png`)) {
        report.screenshots.push(await shoot(page, "onboarding"));
      }
      await skip.click();
    }
    await page.waitForTimeout(700);
    const meshes = await page.getAttribute("#lungs-stage", "data-meshes");
    const aboveFold = await page.evaluate(() => {
      const fold = window.innerHeight;
      const lungs = document.querySelector("#lungs-stage").getBoundingClientRect();
      const wave = document.querySelector("#breath-wave").getBoundingClientRect();
      const cta = document.querySelector("#cta-listen").getBoundingClientRect();
      return {
        fold,
        lungsBottom: lungs.bottom,
        waveBottom: wave.bottom,
        ctaBottom: cta.bottom,
        ctaVisible: cta.top >= 0 && cta.bottom <= fold + 1,
        waveVisible: wave.bottom <= fold + 1,
        lungsVisible: lungs.height > 80 && lungs.top < fold,
      };
    });
    const glbBody = await page.evaluate(async () => {
      const res = await fetch("./models/lungs.glb");
      const buf = await res.arrayBuffer();
      return { status: res.status, bytes: buf.byteLength, url: res.url };
    });
    const shell = await page.evaluate(async () => {
      const manifestRes = await fetch("./manifest.webmanifest");
      const swRes = await fetch("./sw.js");
      const manifest = await manifestRes.json();
      return {
        manifest: manifestRes.status,
        sw: swRes.status,
        name: manifest.name,
        dir: manifest.dir,
        lang: manifest.lang,
      };
    });
    report.shell = shell;
    const shot = await shoot(page, viewport.name);
    if (viewport.width === 390) report.screenshots.push(await shoot(page, "home"));
    report.screenshots.push(shot);
    report.viewports[viewport.name] = { meshes, aboveFold, glbBody, consoleErrors, pageErrors, failed, httpErrors, external, glbResponses };
    report.meshes = meshes;
    report.glb = glbBody;
    report.consoleErrors.push(...consoleErrors);
    report.pageErrors.push(...pageErrors);
    report.failedRequests.push(...failed);
    report.httpErrors.push(...httpErrors);
    report.externalRequests.push(...external);
    await page.close();
  }

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const listenErrors = [];
  mobile.on("console", (msg) => {
    if (msg.type() === "error") listenErrors.push(msg.text());
  });
  mobile.on("pageerror", (error) => listenErrors.push(String(error)));
  await mobile.goto(BASE, { waitUntil: "networkidle" });
  await mobile.waitForSelector('#lungs-stage[data-model-state="ready"]');
  const skipListen = mobile.getByRole("button", { name: "דלג" });
  if (await skipListen.isVisible().catch(() => false)) await skipListen.click();
  await mobile.getByRole("button", { name: "התחל להקשיב לנשימה" }).click();
  await mobile.waitForTimeout(500);
  const listenPhase = await mobile.locator("#phase-label").textContent();
  const listenShot = await shoot(mobile, "stage1-iphone12-listen");
  report.screenshots.push(listenShot);
  report.viewports.listen = { phase: listenPhase, errors: listenErrors };
  await mobile.goto(BASE, { waitUntil: "networkidle" });
  await mobile.waitForSelector('#lungs-stage[data-model-state="ready"]');
  const skipTap = mobile.getByRole("button", { name: "דלג" });
  if (await skipTap.isVisible().catch(() => false)) await skipTap.click();
  await mobile.getByRole("button", { name: "או הקש בקצב הנשימה" }).click();
  await mobile.getByRole("button", { name: "הקשה" }).click();
  await mobile.waitForTimeout(520);
  await mobile.getByRole("button", { name: "הקשה" }).click();
  await mobile.waitForTimeout(520);
  await mobile.getByRole("button", { name: "הקשה" }).click();
  await mobile.getByRole("button", { name: "בוא נתכוונן ביחד" }).click();
  await mobile.getByRole("button", { name: "רגיעה 4-6" }).click();
  await mobile.getByRole("button", { name: "בוא נתכוונן ביחד" }).click();
  await mobile.waitForTimeout(1700);
  report.screenshots.push(await shoot(mobile, "inhale-air"));
  await mobile.waitForTimeout(4600);
  report.screenshots.push(await shoot(mobile, "exhale-air"));
  const guideShot = await shoot(mobile, "stage1-iphone12-guide");
  report.screenshots.push(guideShot);
  const sessionShot = await shoot(mobile, "session-safety");
  report.screenshots.push(sessionShot);
  const guideText = await mobile.locator("#ring-label").textContent();
  const safetyVisible = await mobile.getByRole("button", { name: "איני מרגיש/ה טוב" }).isVisible();
  report.viewports.guide = { ring: guideText, safetyVisible };
  await mobile.getByRole("button", { name: "לנשום בעיניים עצומות" }).click();
  await mobile.waitForTimeout(400);
  report.screenshots.push(await shoot(mobile, "eyes-closed"));
  await mobile.getByRole("button", { name: "להחזיר את המסך" }).click();
  await mobile.getByRole("button", { name: "איני מרגיש/ה טוב" }).click();
  const safetyShot = await shoot(mobile, "safety-sheet");
  report.screenshots.push(safetyShot);
  await mobile.getByRole("button", { name: "הבנתי, אני נח/ה" }).click();
  await mobile.getByRole("button", { name: "תרגילים" }).click();
  const exercisesShot = await shoot(mobile, "exercises");
  report.screenshots.push(exercisesShot);
  await mobile.locator('button.tile[data-preset="sigh"]').click();
  await mobile.getByRole("button", { name: "בוא נתכוונן ביחד" }).click();
  await mobile.waitForFunction(() => document.querySelector("#ring-label")?.textContent === "ועוד שאיפה קטנה", null, { timeout: 8000 });
  report.screenshots.push(await shoot(mobile, "cyclic-sigh"));
  await mobile.getByRole("button", { name: "עצור" }).click();
  await mobile.getByRole("button", { name: "תרגילים" }).click();
  await mobile.evaluate(() => {
    window.__gum = 0;
    const devices = navigator.mediaDevices;
    if (!devices || typeof devices.getUserMedia !== "function") return;
    const orig = devices.getUserMedia.bind(devices);
    devices.getUserMedia = function gumSpy(...args) {
      window.__gum += 1;
      return orig(...args);
    };
  });
  await mobile.locator('button.tile[data-preset="relax"]').click();
  await mobile.getByRole("button", { name: "בוא נתכוונן ביחד" }).click();
  await mobile.waitForTimeout(700);
  report.guidedFromTileMicCalls = await mobile.evaluate(() => window.__gum || 0);
  report.screenshots.push(await shoot(mobile, "guided-from-tile"));
  await mobile.waitForTimeout(1200);
  await mobile.getByRole("button", { name: "עצור" }).click();
  const summaryShot = await shoot(mobile, "summary");
  report.screenshots.push(summaryShot);
  await mobile.getByRole("button", { name: "היסטוריה" }).click();
  const historyShot = await shoot(mobile, "history");
  report.screenshots.push(historyShot);
  await mobile.getByRole("button", { name: "הגדרות" }).click();
  const settingsShot = await shoot(mobile, "settings");
  report.screenshots.push(settingsShot);
  await mobile.locator("#night").check();
  report.screenshots.push(await shoot(mobile, "night-mode"));
  await mobile.locator("#night").uncheck();
  await mobile.getByRole("button", { name: "בדיקת מיקרופון" }).click();
  await mobile.waitForTimeout(600);
  report.screenshots.push(await shoot(mobile, "mic-diagnostics"));
  await mobile.getByRole("button", { name: "בית" }).click();
  await mobile.locator("#recommend-card").scrollIntoViewIfNeeded();
  report.screenshots.push(await shoot(mobile, "home-recommendation"));
  await mobile.getByRole("button", { name: "לנשום עם אוזניות" }).click();
  await mobile.waitForTimeout(700);
  report.screenshots.push(await shoot(mobile, "headphones-mode"));
  await mobile.getByRole("button", { name: "עצור" }).click();
  await mobile.getByRole("button", { name: "בית" }).click();
  await mobile.getByRole("button", { name: "או הניחו את הטלפון על הבטן" }).click();
  report.screenshots.push(await shoot(mobile, "hands-free-intro"));
  await mobile.getByRole("button", { name: "הטלפון על הבטן" }).click();
  await mobile.evaluate(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const send = (z) => {
      const ev = new Event("devicemotion");
      ev.accelerationIncludingGravity = { x: 0, y: 0, z };
      window.dispatchEvent(ev);
    };
    for (let i = 0; i < 48; i += 1) {
      send(9.81);
      await sleep(50);
    }
    for (let i = 0; i < 220; i += 1) {
      send(9.81 + 0.5 * Math.sin(2 * Math.PI * 0.28 * i * 0.05));
      await sleep(50);
    }
  });
  await mobile.locator("#belly-status").waitFor({ state: "visible" });
  report.screenshots.push(await shoot(mobile, "hands-free-session"));
  report.bellyStatus = (await mobile.locator("#belly-status").textContent()) || "";
  await mobile.getByRole("button", { name: "עצור" }).click();
  const print = mobile.locator("#breath-print");
  report.fingerprintVisible = await print.isVisible().catch(() => false);
  if (report.fingerprintVisible) await print.scrollIntoViewIfNeeded();
  report.screenshots.push(await shoot(mobile, "summary-fingerprint"));
  await mobile.evaluate(() => {
    const key = "shazam-neshimot.v1";
    const prev = JSON.parse(localStorage.getItem(key) || "{}");
    const now = Date.now();
    prev.onboarded = true;
    prev.sessions = [0, 1, 2].map((i) => ({
      id: `trend-${i}`,
      protocolId: "relax",
      protocolLabel: "רגיעה 4-6",
      startedAt: new Date(now - i * 86400000).toISOString(),
      durationSec: 120,
      cycles: 8,
      breaths: 8,
      bpmBefore: 16 - i,
      bpmPracticed: 10 - i,
      endedBy: "complete",
    }));
    localStorage.setItem(key, JSON.stringify(prev));
  });
  await mobile.reload({ waitUntil: "networkidle" });
  await mobile.waitForSelector('#lungs-stage[data-model-state="ready"]');
  await mobile.locator("#trend-card").evaluate((el) => el.scrollIntoView({ block: "center" }));
  report.screenshots.push(await shoot(mobile, "home-trend"));
  await mobile.getByRole("button", { name: "פרטיות", exact: true }).click();
  const credit = await mobile.locator(".credit").textContent();
  report.credit = credit?.trim();

  const denied = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  denied.on("pageerror", (error) => listenErrors.push(String(error)));
  await denied.goto(BASE, { waitUntil: "networkidle" });
  await denied.waitForSelector('#lungs-stage[data-model-state="ready"]');
  const skipDenied = denied.getByRole("button", { name: "דלג" });
  if (await skipDenied.isVisible().catch(() => false)) await skipDenied.click();
  await denied.evaluate(() => {
    const devices = navigator.mediaDevices;
    if (!devices) return;
    devices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await denied.getByRole("button", { name: "התחל להקשיב לנשימה" }).click();
  await denied.locator("#ring-label").waitFor({ state: "visible" });
  report.micDeniedNote = (await denied.locator("#pace-copy").textContent()) || "";
  report.micDeniedScreen = await denied.evaluate(() => document.querySelector("#app")?.dataset.screen || "");
  await denied.close();

  const paced = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  paced.on("pageerror", (error) => listenErrors.push(String(error)));
  await paced.goto(BASE, { waitUntil: "networkidle" });
  await paced.waitForSelector('#lungs-stage[data-model-state="ready"]');
  const skipPaced = paced.getByRole("button", { name: "דלג" });
  if (await skipPaced.isVisible().catch(() => false)) await skipPaced.click();
  await paced.evaluate(() => {
    const key = "shazam-neshimot.v1";
    const prev = JSON.parse(localStorage.getItem(key) || "{}");
    prev.ambience = "ocean";
    prev.onboarded = true;
    localStorage.setItem(key, JSON.stringify(prev));
  });
  await paced.reload({ waitUntil: "networkidle" });
  await paced.waitForSelector('#lungs-stage[data-model-state="ready"]');
  await paced.getByRole("button", { name: "תרגול מודרך בלי מיקרופון" }).click();
  await paced.getByRole("button", { name: "בוא נתכוונן ביחד" }).click();
  await paced.getByRole("button", { name: "להשהות" }).click();
  await paced.waitForTimeout(3000);
  report.pauseLabel = (await paced.locator("#pause-guide").textContent()) || "";
  await paced.getByRole("button", { name: "לנשום בעיניים עצומות" }).click();
  await paced.locator("#eyes-phase").click();
  report.eyesTaps = await paced.locator("#eyes-overlay").getAttribute("data-taps");
  await paced.getByRole("button", { name: "להחזיר את המסך" }).click();
  await paced.getByRole("button", { name: "להמשיך" }).click();
  await paced.getByRole("button", { name: "עצור" }).click();
  report.pausedClock = (await paced.locator("#summary-duration").textContent()) || "";
  report.pausedBreaths = (await paced.locator("#summary-cycles").textContent()) || "";
  await paced.close();
  report.consoleErrors.push(...listenErrors);

  await mobile.close();
  await browser.close();

  const problems = [];
  if (report.glb?.status !== 200 || report.glb?.bytes !== 1923452) problems.push(`glb ${JSON.stringify(report.glb)}`);
  if (!String(report.meshes).includes("lungs") || !String(report.meshes).includes("trachea_larynx")) {
    problems.push(`meshes ${report.meshes}`);
  }
  if (report.consoleErrors.length) problems.push(`console ${report.consoleErrors.join(" | ")}`);
  if (report.pageErrors.length) problems.push(`pageerror ${report.pageErrors.join(" | ")}`);
  if (report.failedRequests.length) problems.push(`failed ${report.failedRequests.join(" | ")}`);
  if (report.httpErrors.length) problems.push(`http ${report.httpErrors.join(" | ")}`);
  if (report.externalRequests.length) problems.push(`external ${report.externalRequests.join(" | ")}`);
  for (const [name, info] of Object.entries(report.viewports)) {
    if (!info.aboveFold) continue;
    if (!info.aboveFold.ctaVisible || !info.aboveFold.waveVisible || !info.aboveFold.lungsVisible) {
      problems.push(`fold ${name} ${JSON.stringify(info.aboveFold)}`);
    }
  }
  if (!report.credit?.includes("CC-BY")) problems.push(`credit ${report.credit}`);
  if (report.viewports.listen?.phase?.trim() !== "שומע נשימה...") {
    problems.push(`listen phase ${report.viewports.listen?.phase}`);
  }
  if (report.viewports.listen?.errors?.length) {
    problems.push(`listen errors ${report.viewports.listen.errors.join(" | ")}`);
  }
  if (report.viewports.guide?.ring?.trim() !== "שאיפה" && report.viewports.guide?.ring?.trim() !== "נשיפה" && report.viewports.guide?.ring?.trim() !== "החזקה" && report.viewports.guide?.ring?.trim() !== "ועוד שאיפה קטנה") {
    problems.push(`guide ring ${report.viewports.guide?.ring}`);
  }
  if (!report.viewports.guide?.safetyVisible) problems.push("safety button hidden");
  if (report.guidedFromTileMicCalls !== 0) problems.push(`tile mic calls ${report.guidedFromTileMicCalls}`);
  if (!String(report.bellyStatus || "").includes("נושם")) problems.push(`belly ${report.bellyStatus}`);
  if (!report.fingerprintVisible) problems.push("fingerprint hidden");
  if (report.micDeniedScreen !== "guide" || !String(report.micDeniedNote).includes("בלי מיקרופון")) {
    problems.push(`mic denied ${report.micDeniedScreen} ${report.micDeniedNote}`);
  }
  if (report.pauseLabel?.trim() !== "להמשיך") problems.push(`pause label ${report.pauseLabel}`);
  const pausedClock = String(report.pausedClock || "").match(/\((\d+):(\d+)\)/);
  const pausedSec = pausedClock ? Number(pausedClock[1]) * 60 + Number(pausedClock[2]) : 99;
  if (pausedSec >= 4) problems.push(`paused duration ${report.pausedClock}`);
  if (report.eyesTaps !== "1" || !String(report.pausedBreaths).includes("נשימות: 0")) {
    problems.push(`eyes taps ${report.eyesTaps} breaths ${report.pausedBreaths}`);
  }
  if (report.shell?.manifest !== 200 || report.shell?.sw !== 200) problems.push(`shell ${JSON.stringify(report.shell)}`);
  if (report.shell?.name !== "שזם נשימות" || report.shell?.dir !== "rtl") problems.push(`manifest ${JSON.stringify(report.shell)}`);
  report.ok = problems.length === 0;
  report.problems = problems;
  await writeFile(`${OUT}/stage1-verify.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, problems, screenshots: report.screenshots, glb: report.glb, credit: report.credit }, null, 2));
  if (!report.ok) process.exitCode = 1;
} catch (error) {
  console.error(error);
  console.error(previewLog);
  process.exitCode = 1;
} finally {
  preview.kill("SIGTERM");
}
