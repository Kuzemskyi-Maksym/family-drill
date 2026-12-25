import { expect, test } from "@playwright/test";

test("go along, then get a replay and a card", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Start the practice call" }).click();
  await page.getByRole("button", { name: "Answer" }).click();
  for (const reply of ["Yes. What happened?", "Oh no. What should I do?", "I understand. I won't tell anyone.", "OK, I'll read you the code."]) {
    await expect(page.getByText("Practice call. Nothing here is real.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Hang up" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Stop practice" })).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: reply }).click();
  }
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Many people would keep talking");
  await expect(page.getByText("A good moment to hang up")).toHaveCount(1);
  await page.getByRole("button", { name: "Make our safety card" }).click();
  await expect(page.getByText("Our safe word", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("hang up in Ukrainian", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Українська" }).click();
  await page.getByRole("radio", { name: /Родич/ }).check();
  await page.getByRole("button", { name: "Почати тренувальний дзвінок" }).click();
  await page.getByRole("button", { name: "Відповісти" }).click();
  await page.getByRole("button", { name: "А ви хто?" }).click();
  await page.getByRole("button", { name: "Покласти слухавку" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ви поклали слухавку");
});

test("stop is one tap and no screen scrolls sideways", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Start the practice call" }).click();
  await page.getByRole("button", { name: "Answer" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: "Stop practice" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Practice stopped");
});
