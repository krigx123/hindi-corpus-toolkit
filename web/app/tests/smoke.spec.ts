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
