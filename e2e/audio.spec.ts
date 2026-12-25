import { expect, test, type Page } from "@playwright/test";
import { copy } from "../lib/copy";
import { scenarioSchema, getNode, type Locale, type SpokenIntent } from "../lib/scenario";
import { readFileSync } from "node:fs";

test.describe.configure({ mode: "parallel" });
// A silent output that needs no sound card. Opening a real one can take several seconds when tests run together.
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH, args: ["--disable-audio-output"] } });

const load = (id: string) => scenarioSchema.parse(JSON.parse(readFileSync(`content/scenarios/${id}.json`, "utf8")));
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const audioState = (page: Page) =>
  page.locator("audio").evaluate((a: HTMLAudioElement) => ({ file: a.currentSrc && new URL(a.currentSrc).pathname, paused: a.paused, time: a.currentTime }));

async function open(page: Page, locale: Locale, title: string) {
  await page.goto("/demo");
  if (locale === "uk") await button(page, "Українська").click();
  await page.getByRole("radio", { name: title }).check();
}

for (const locale of ["en", "uk"] as const) {
  for (const id of ["bank-security", "relative-trouble"]) {
    // Together these three conversations play every line.
    for (const intent of ["comply", "refuse", "doubt"] as const satisfies SpokenIntent[]) {
      test(`${locale} ${id}: always ${intent}, each line plays its own recording`, async ({ page }) => {
        const s = load(id);
        const t = copy[locale];
        await open(page, locale, s.title[locale]);
        await button(page, t.start).click();
        await button(page, t.answer).click();
        let node = getNode(s, s.start);
        while (node.kind === "line") {
          const file = `/audio/${locale}/${id}/${node.id}.mp3`;
          await expect.poll(() => audioState(page)).toMatchObject({ file, paused: false });
          await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(0);
          await expect(page.getByRole("heading", { level: 1 })).toContainText(node.text[locale]);
          await expect(button(page, t.hangUp)).toBeInViewport({ ratio: 1 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
          await button(page, node.replies.find((r) => r.intent === intent)![locale]).click();
          node = getNode(s, node.next[intent]);
        }
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(node.outcome === "went_along" ? t.along : t.safeByCaller);
        expect((await audioState(page)).paused).toBe(true);
      });
    }
  }
}

for (const control of ["hangUp", "stop"] as const) {
  test(`${control} silences the caller at once`, async ({ page }) => {
    await open(page, "en", load("bank-security").title.en);
    await button(page, copy.en.start).click();
    await button(page, copy.en.answer).click();
    await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(0);
    await button(page, copy.en[control]).click();
    expect((await audioState(page)).paused).toBe(true);
  });
}

test("sound turned off before the call stays off until it is turned on", async ({ page }) => {
  const t = copy.en;
  const requests: string[] = [];
  page.on("request", (r) => r.url().includes("/audio/") && requests.push(r.url()));
  await open(page, "en", load("bank-security").title.en);
  await button(page, t.soundOff).click();
  await button(page, t.start).click();
  await expect(button(page, t.soundOn)).toBeVisible();
  await button(page, t.answer).click();
  await button(page, "Yes. What happened?").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("move your savings");
  await expect(button(page, t.listenAgain)).toHaveCount(0);
  expect((await audioState(page)).paused).toBe(true);
  expect(requests).toEqual([]);

  await button(page, t.soundOn).click();
  await expect.poll(() => audioState(page)).toMatchObject({ file: "/audio/en/bank-security/fear.mp3", paused: false });
  await button(page, t.soundOff).click();
  expect((await audioState(page)).paused).toBe(true);
});

test("listen again starts the line from the beginning", async ({ page }) => {
  await open(page, "en", load("bank-security").title.en);
  await button(page, copy.en.start).click();
  await button(page, copy.en.answer).click();
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(1.5);
  await button(page, copy.en.listenAgain).click();
  expect((await audioState(page)).time).toBeLessThan(1);
  await expect.poll(() => audioState(page)).toMatchObject({ file: "/audio/en/bank-security/opening.mp3", paused: false });
});

test("the call works with captions when audio cannot load", async ({ page }) => {
  const t = copy.en;
  await page.route("**/audio/**", (route) => route.abort());
  await open(page, "en", load("bank-security").title.en);
  await button(page, t.start).click();
  await button(page, t.answer).click();
  await expect(page.getByRole("status")).toHaveText(t.audioFailed);
  await button(page, "Yes. What happened?").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("move your savings");
  await button(page, t.hangUp).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.safeByYou);
});
