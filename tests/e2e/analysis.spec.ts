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
  await page.getByRole("button", { name: "Edit experiment range" }).click();
  const first = page.getByRole("group", { name: "First variable" });
  await first.getByLabel("Increment").fill("1");
  await expect(page.getByRole("alert")).toContainText("49");
  await expect(heat).toHaveCount(0);
  await first.getByLabel("Parameter").selectOption("wind");
  await first.getByLabel("Increment").fill("5");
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

test("opens the featured case at the reported cell and restores its assumptions", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("link", { name: /30 more minutes/ }).click();
  const heat = page.getByRole("region", { name: "Sensitivity heatmap" });
  const example = heat.getByRole("button", {
    name: /150, Spending limit .* 120, Qualifying airports 1,349/,
  });
  await expect(example).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/339 more choices/)).toBeVisible();
  expect(await heat.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.getByRole("button", { name: "Edit experiment range" }).click();
  await page
    .getByRole("group", { name: "First variable" })
    .getByLabel("Baseline")
    .fill("90");
  await expect(heat).toHaveCount(0);
  await page.getByRole("button", { name: "Reset scenario" }).click();
  await expect(example).toHaveAttribute("aria-pressed", "true");
  await expect(
    page
      .getByRole("region", { name: "Baseline versus alternative" })
      .getByRole("row")
      .filter({ hasText: "Municipalities" })
      .getByRole("cell"),
  ).toHaveText(["649", "914", "+265"]);
  await page.reload();
  await expect(example).toHaveAttribute("aria-pressed", "true");
});
test("reports damaged explorer links, prevents impossible fuel and resets", async ({
  page,
}) => {
  await page.goto("./?reach=broken#explorer");
  await expect(page.getByRole("alert")).toContainText("shared settings");
  await page.getByRole("button", { name: "Reset scenario" }).click();
  await expect(page).toHaveURL(/\/aeroreach\/#explorer$/);
  await page.getByLabel("Starting fuel (US gal)").fill("3");
  await expect(page.getByRole("alert")).toContainText("Reserve cannot exceed");
  await expect(page.getByText(/Results still use/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Apply scenario" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Reset scenario" }).click();
  await expect(page.getByLabel("Starting fuel (US gal)")).toHaveValue("24");
  await expect(
    page.getByRole("heading", { name: "Within modeled limits from KGMU" }),
  ).toBeVisible();
});
test("avoids reporting overlap for a single compatible aircraft", async ({
  page,
}) => {
  await page.goto("./#comparison");
  await page.getByLabel("Comparison mode").selectOption("Accessibility");
  await page.getByLabel("Shared starting fuel (US gal)").fill("50");
  await expect(
    page.getByText(/At least two compatible scenarios/),
  ).toBeVisible();
  await expect(page.getByText(/Shared by all/)).toHaveCount(0);
  await expect(
    page.locator("summary").filter({ hasText: /exclusive destinations/ }),
  ).toHaveCount(0);
});
