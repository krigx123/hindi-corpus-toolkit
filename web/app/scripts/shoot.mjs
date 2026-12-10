// Screenshot pages at 1440px and 390px (light, and dark with --dark) and report console errors.
// usage: node scripts/shoot.mjs <outdir> <route[:name]>... [--dark] [--full] [--base=http://127.0.0.1:5173] [--wait=selector]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const args = process.argv.slice(2);
const out = args[0];
const flags = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.slice(2).split("="); return [k, v ?? true]; }));
const routes = args.slice(1).filter((a) => !a.startsWith("--"));
const base = flags.base ?? "http://127.0.0.1:5173";
const scale = flags.scale ? Number(flags.scale) : 1;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
let failed = 0;
for (const scheme of flags.dark ? ["dark"] : flags.both ? ["light", "dark"] : ["light"]) {
  for (const [w, h, tag] of [[1440, 900, "1440"], [390, 844, "390"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, colorScheme: scheme });
    for (const r of routes) {
      const [route, name0] = r.split(":");
      const name = name0 ?? (route.replace(/\//g, "") || "overview");
      const page = await ctx.newPage();
      const errs = [];
      page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
      page.on("pageerror", (e) => errs.push(String(e)));
      await page.goto(base + route, { waitUntil: "networkidle" });
      if (flags.wait) await page.waitForSelector(flags.wait, { timeout: 20000 }).catch(() => errs.push("wait timeout " + flags.wait));
      await page.waitForTimeout(Number(flags.settle ?? 900));
      await page.evaluate(() => document.fonts.ready);
      const file = `${out}/${name}-${tag}${scheme === "dark" ? "-dark" : ""}.png`;
      await page.screenshot({ path: file, fullPage: !!flags.full });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      console.log(file, errs.length ? "ERRORS: " + errs.join(" | ") : "ok", overflow > 0 ? `H-OVERFLOW ${overflow}px` : "");
      if (errs.length || overflow > 0) failed++;
      await page.close();
    }
    await ctx.close();
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
