import { expect, test, type Page } from "@playwright/test";
import { copy } from "../lib/copy";
import type { Locale } from "../lib/scenario";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function createLinks(page: Page, locale: Locale) {
  await page.goto("/");
  if (locale === "uk") await button(page, "Українська").click();
  await button(page, copy[locale].create).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy[locale].sendTitle);
  return {
    participant: (await page.getByTestId("participant-link").textContent())!,
    results: (await page.getByTestId("results-link").textContent())!,
  };
}

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
}

test("invite, go along, share once, and read a kind result in Ukrainian", async ({ page, browser }) => {
  const t = copy.uk;
  const links = await createLinks(page, "uk");
  await expect(page.getByRole("img", { name: t.qrLabel })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Лише для вас. Не надсилайте" })).toBeVisible();
  await noSidewaysScroll(page);

  const organiser = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await organiser.goto(links.results);
  await expect(organiser.getByRole("heading", { level: 1 })).toHaveText(t.pendingTitle);

  await page.goto(links.participant);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.consentTitle);
  await expect(page.getByRole("radio")).toHaveCount(0);
  await button(page, t.start).click();
  await button(page, t.answer).click();
  for (const reply of ["Так. А що сталося?", "Ой, лишенько. Що мені робити?", "Розумію. Нікому не скажу.", "Добре, зараз прочитаю код."]) {
    await button(page, reply).click();
  }
  await expect(page.getByText(t.outcomes.went_along)).toBeVisible();
  await noSidewaysScroll(page);
  await organiser.reload();
  await expect(organiser.getByRole("heading", { level: 1 })).toHaveText(t.pendingTitle);

  await button(page, t.share).click();
  await expect(page.getByText(t.shareStatuses.shared)).toBeVisible();
  await expect(button(page, t.share)).toHaveCount(0);

  await organiser.reload();
  await expect(organiser.getByRole("heading", { level: 1 })).toHaveText(t.resultTitles.went_along);
  await expect(organiser.getByText(t.nextSteps.went_along)).toBeVisible();
  await expect(organiser.locator(".flags li")).toHaveText(["Видає себе за посадовця", "Лякає", "Квапить", "Просить мовчати", "Просить код"]);
  await noSidewaysScroll(organiser);
  await button(organiser, t.toCard).click();
  await expect(organiser.getByRole("heading", { level: 1 })).toHaveText(t.cardTitle);

  // A second visit cannot replace the first result.
  await page.goto(links.participant);
  await button(page, t.start).click();
  await button(page, t.answer).click();
  await button(page, t.hangUp).click();
  await button(page, t.share).click();
  await expect(page.getByText(t.shareStatuses.already_shared)).toBeVisible();
});

test("stopping never offers to share, and neither does the demo", async ({ page }) => {
  const t = copy.en;
  const { participant } = await createLinks(page, "en");
  await page.goto(participant);
  await button(page, t.start).click();
  await button(page, t.stop).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.stoppedTitle);
  await expect(button(page, t.share)).toHaveCount(0);

  await page.goto("/demo");
  await button(page, t.start).click();
  await button(page, t.answer).click();
  await button(page, t.hangUp).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.safeByYou);
  await expect(button(page, t.share)).toHaveCount(0);
});

test("each link opens only its own page, and dead links are a real 404", async ({ page, request }) => {
  const links = await createLinks(page, "en");
  const participant = new URL(links.participant).pathname;
  const results = new URL(links.results).pathname;
  for (const path of [participant, results]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  const swapped = [participant.replace("/d/", "/r/"), results.replace("/r/", "/d/"), `/d/${"A".repeat(43)}`, "/r/x"];
  for (const path of swapped) expect((await request.get(path)).status(), path).toBe(404);
  await page.goto(swapped[0]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.en.notFoundTitle);
});

for (const locale of ["en", "uk"] as const) {
  test(`too many new links: a clear message and a way to practise (${locale})`, async ({ page }) => {
    const t = copy[locale];
    await page.route("**/api/drills", (route) => route.fulfill({ status: 429, json: { error: "too_many" } }));
    await page.goto("/");
    if (locale === "uk") await button(page, "Українська").click();
    await button(page, t.create).click();
    await expect(page.getByText(t.createLimited)).toBeVisible();
    await noSidewaysScroll(page);
    await page.getByRole("link", { name: t.openDemo }).click();
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.en.consentTitle);
  });
}
