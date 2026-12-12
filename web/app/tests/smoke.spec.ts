import { expect, test, type Page } from "@playwright/test";

/* Pastes sample Hindi text into every screen, checks that results appear, and fails on any console error. */

const ZWJ = "‍";
const TEST_WORDS = `फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्${ZWJ}ट`;

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

async function sampleText(page: Page) {
  const r = await page.request.get("/api/samples-articles");
  const arts = await r.json();
  return arts[1].text as string;
}

for (const width of [1440, 390]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: width > 600 ? 900 : 844 } });

    test("overview shows the route with numbers from the results", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reading the newsroom, not the news");
      await expect(page.locator(".station")).toHaveCount(6);
      await expect(page.locator(".station.p2 .figure-num").first()).toContainText("94.3%");
      expect(errors).toEqual([]);
    });

    test("analyze: pasted text gives results", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/analyze");
      const text = await sampleText(page);
      await page.getByRole("radio", { name: "Paste" }).check();
      await page.locator("#an-paste").fill(text);
      await page.getByRole("button", { name: "Analyze", exact: true }).click();
      await expect(page.getByRole("tab").first()).toBeVisible();
      await page.getByRole("tab", { name: /Sentences/ }).click();
      await expect(page.locator("ol.sentences li").first()).toBeVisible();
      expect(errors).toEqual([]);
    });

    test("orthography lens: test words are marked whole and normalised", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/lens");
      await page.locator("#lens-text").fill(TEST_WORDS);
      const reading = page.locator(".reading:not(.is-stale)");
      await expect(reading.locator(".mk")).toHaveCount(4, { timeout: 10_000 });   // the preloaded article is replaced
      await expect(reading.locator(".mk-nukta")).toHaveText("फ़ि");
      await expect(reading.locator(".mk-nasal_cluster")).toHaveText("न्दी");
      await expect(reading.locator(".mk-chandrabindu")).toHaveText("हाँ");
      await expect(reading.locator(".mk-invisible").first()).toContainText(`स्${ZWJ}ट`);
      await expect(reading).toContainText("क्षत्रिय");
      await page.getByRole("radio", { name: /Normalise/ }).check();
      await expect(page.locator(".reading del").first()).toBeVisible();
      await expect(page.locator(".reading ins").filter({ hasText: "हिंदी" })).toHaveCount(1);
      // a longer article gives a confident prediction
      await page.locator("#lens-text").fill(await sampleText(page));
      await expect(page.locator(".plate-en")).not.toHaveText("Predicted publisher", { timeout: 15_000 });
      expect(errors).toEqual([]);
    });

    test("shortcut audit: charts render and the detector flags the viral story", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/audit");
      await expect(page.locator(".hbars").first()).toBeVisible();
      await expect(page.locator(".verdict").first()).toContainText(/Fake|Real/, { timeout: 15_000 });
      // the first sample is a genuine BBC story: labelled real, flagged fake as written
      const samples = page.locator("#try-sample option:not([disabled])");
      if (await samples.count()) {
        await expect(page.getByText(/Actually real/)).toBeVisible();
        await expect(page.locator(".verdict .v").first()).toContainText("Fake");
        await page.locator("#try-sample").selectOption({ index: (await samples.count()) });   // last: a real report
        await expect(page.locator(".verdict .v").first()).toContainText(/Fake|Real/);
      }
      await page.locator("#try-text").fill(TEST_WORDS);
      await expect(page.locator(".verdict").first()).toContainText(/Fake|Real/);
      expect(errors).toEqual([]);
    });

    test("methods: sources and splits from the data log", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/methods");
      await expect(page.getByRole("heading", { name: "Sources and licences" })).toBeVisible();
      await expect(page.locator("table.timetable").first()).toContainText("18,389,223");
      expect(errors).toEqual([]);
    });
  });
}

/* ---------------------------------------------------------------- Phase 1 stations */
const TRICKY = "डॉ. एस. के. सिंह ने 3.5 करोड़ दिए।";

for (const width of [1440, 390]) {
  test.describe(`Phase 1 at ${width}px`, () => {
    test.use({ viewport: { width, height: width > 600 ? 900 : 844 } });

    test("corpus: sources, format checks and the token waterfall", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/corpus");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Corpus");
      await expect(page.locator(".source-card")).toHaveCount(6);
      await expect(page.locator(".waterfall .hb-row")).toHaveCount(10);
      await expect(page.locator(".waterfall")).toContainText("18,389,223");
      await page.locator("#funnel-src").selectOption("oneindia_boom");
      await expect(page.locator(".waterfall .wf-total").first()).toContainText("4,984,240");
      // the chapter strip marks this station
      await expect(page.locator(".chapter-line li.here")).toContainText("Corpus");
      expect(errors).toEqual([]);
    });

    test("cleaning lab: rules switch on and off, hidden characters show", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/cleaning");
      await page.locator("#lab-text").fill(`${TEST_WORDS} | ${TRICKY}`);
      await expect(page.locator(".lab-line")).toHaveCount(1);
      await expect(page.locator(".lab-line-meta")).toContainText("ZWJ");
      const zw = page.locator(".rule-list li").filter({ hasText: "Zero-width" });
      await expect(zw.locator(".rule-count")).toHaveText("1 change");
      await page.getByRole("radio", { name: "All steps" }).check();
      await expect(page.locator(".lab-text ins").filter({ hasText: "।" }).first()).toBeVisible();
      await zw.getByRole("checkbox").uncheck();
      await expect(zw.locator(".rule-count")).toHaveText("off");
      expect(errors).toEqual([]);
    });

    test("sentence splitter: every decision has a rule", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/sentences");
      await page.locator("#seg-text").fill(`${TRICKY} क्या यह सही है? हाँ!`);
      await expect(page.locator(".seg-col").first()).toContainText("3 sentences");
      await page.getByRole("button", { name: /डॉ\.: abbreviation/ }).click();
      await expect(page.locator(".rule-panel")).toContainText("abbreviation");
      await expect(page.locator(".seg-col.naive .seg-col-head")).toContainText("6 sentences");
      await page.getByRole("button", { name: "| as danda" }).click();
      await expect(page.locator(".seg-col").first()).toContainText("2 sentences");
      await expect(page.locator(".error-case").first()).toBeVisible();
      expect(errors).toEqual([]);
    });

    test("vocabulary: coverage slider, word lookup and your text", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/vocabulary");
      await page.getByRole("button", { name: "90%" }).click();
      await expect(page.locator(".cov-readout")).toContainText("7,446");
      const slider = page.getByRole("slider");
      await slider.focus();
      await page.keyboard.press("Home");
      await expect(slider).toHaveAttribute("aria-valuenow", "1");
      await page.locator("#ws-q").fill("हिन्दी");
      await page.getByRole("button", { name: "हिन्दी", exact: true }).click();
      await expect(page.locator(".word-card .akshara")).toHaveCount(2);
      await expect(page.locator(".word-card .term-list")).toContainText("हिंदी");
      await page.locator("#yt-text").fill(`${TEST_WORDS} झकझकाहटवाला`);
      await page.getByRole("button", { name: "Compare with the corpus" }).click();
      await expect(page.getByText("Words the corpus has never seen")).toBeVisible();
      await expect(page.locator(".unseen-list")).toContainText("झकझकाहटवाला");
      expect(errors).toEqual([]);
    });

    test("lengths and variants: words broken into aksharas, variant groups, bridge to Phase 2", async ({ page }) => {
      const errors = watchConsole(page);
      await page.goto("/lengths");
      await expect(page.locator(".word-breaker .akshara")).toHaveText(["क्ष", "त्रि", "य"]);
      await page.locator(".word-breaker").getByRole("button", { name: `पोस्${ZWJ}ट` }).click();
      await expect(page.locator(".word-breaker .tag-hidden")).toHaveText("ZWJ");
      await expect(page.locator(".variant-table tbody tr").first()).toBeVisible();
      await page.getByRole("link", { name: /Open the Orthography lens/ }).click();
      await expect(page).toHaveURL(/\/lens$/);
      expect(errors).toEqual([]);
    });
  });
}
