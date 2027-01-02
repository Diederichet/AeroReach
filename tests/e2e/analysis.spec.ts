import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.abort(),
  );
});
test("links a study, changes two dimensions and rejects oversized runs", async ({
  page,
}) => {
  await page.goto("./#insights");
  await page.getByRole("button", { name: "Six analytical studies" }).click();
  const study = page
    .getByRole("article")
    .filter({ hasText: "Which limits exclude destinations?" });
  await study.getByRole("link", { name: "Test this scenario" }).click();
  await expect(page).toHaveURL(/#analysis\/constraints$/);
  const heat = page.getByRole("region", { name: "Sensitivity heatmap" });
  await expect(heat).toBeVisible({ timeout: 15000 });
  await heat.getByRole("button").first().click();
  await expect(page.getByLabel("Alternative sample")).toHaveValue("0");
  await page.getByLabel("Output measure").selectOption("towns");
  await expect(heat).toContainText("Municipalities");
  const first = page.getByRole("group", { name: "First variable" });
  await first.getByLabel("Increment").fill("1");
  await expect(page.getByRole("alert")).toContainText("49");
  await expect(heat).toHaveCount(0);
  await first.getByLabel("Increment").fill("20");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await page.getByRole("button", { name: "Cancel calculation" }).click();
  await page.getByLabel("Second variable", { exact: true }).uncheck();
  await first.getByLabel("Parameter").selectOption("wind");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText("One-variable response")).toBeVisible({
    timeout: 15000,
  });
  await expect(heat).toHaveCount(0);
  await page.getByRole("button", { name: "Break-even" }).click();
  await expect(page.getByText(/124\.3571 NM/)).toBeVisible();
  await page.getByLabel("Time saving sought").fill("600");
  await expect(
    page.getByText("No crossing in the tested domain").first(),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("compares and exports the actual inputs of two saved trips", async ({
  page,
}) => {
  await page.goto("./#trip");
  await page.getByLabel("Itinerary name").fill("Morning");
  await page.getByRole("button", { name: "Save itinerary" }).click();
  await page.getByLabel("Wind speed (kt)").fill("18");
  await page.getByLabel("Itinerary name").fill("Afternoon");
  await page.getByRole("button", { name: "Save itinerary" }).click();
  await page.goto("./#analysis");
  await page.getByRole("button", { name: "Saved trips" }).click();
  await page.getByLabel("Show changes only").check();
  await expect(
    page.getByRole("region", { name: "Saved assumptions" }),
  ).toContainText("Changed · 18");
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export both trips and differences" })
    .click();
  const report = JSON.parse(
    readFileSync(await (await download).path(), "utf8"),
  );
  expect(
    report.inputs.map((r: { trip: { windKt: number } }) => r.trip.windKt),
  ).toEqual([0, 18]);
  expect(report.changes).toContainEqual({
    label: "Wind (kt)",
    changed: true,
    left: 0,
    right: 18,
  });
  expect(report.snapshot.count).toBeGreaterThan(0);
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
});
