import { expect, test } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.abort(),
  );
  await page.goto("./");
});
test("loads the regional map and reads an airport record without street tiles", async ({
  page,
}) => {
  await expect(
    page.getByRole("heading", { name: "Flight overview" }),
  ).toBeVisible();
  await expect(page.getByText("Offline atlas · Natural Earth")).toBeVisible();
  await page.getByTitle("KLQK", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("OurAirports ID")).toBeVisible();
  await expect(dialog.getByText("Pickens County Airport")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("searches, persists a departure, and recalculates a trip", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Change departure airport", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Search airports" }).fill("KGYH");
  await page.getByRole("button", { name: /KGYH.*Donaldson/ }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Donaldson Field Airport" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open trip simulator" }).click();
  await expect(
    page.getByRole("button", { name: /Departure KGYH/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Destination / }).click();
  await page.getByRole("textbox", { name: "Search airports" }).fill("KCEU");
  await page.getByRole("button", { name: /KCEU.*Oconee/ }).click();
  const field = page.getByLabel("Fuel price");
  await field.fill("0");
  await expect(page.getByText("$0.00", { exact: true })).toBeVisible();
  await field.fill("-2");
  await expect(page.getByRole("alert")).toBeVisible();
});
test("navigates the catalog, comparison, library and methodology", async ({
  page,
}, info) => {
  async function go(name: string) {
    if (info.project.name === "mobile")
      await page.getByRole("button", { name: "Toggle navigation" }).click();
    await page
      .getByRole("navigation")
      .getByRole("link", { name, exact: true })
      .click();
  }
  await go("Destination explorer");
  const sort = page.getByLabel("Sort by");
  const distances = () =>
    page.locator(".results .airport-row b").allTextContents();
  const nearest = (await distances())[0];
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await sort.selectOption("furthest");
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();
  const descending = (await distances()).map(parseFloat);
  expect(descending).toEqual([...descending].sort((a, b) => b - a));
  expect(descending[0]).toBeGreaterThan(parseFloat(nearest!));
  await sort.selectOption("popularity");
  const counts = await page
    .locator(".results .airport-row small")
    .allTextContents();
  const reported = counts.map((label) =>
    Number(label.match(/· (\d+) OurAirports comments?$/)?.[1]),
  );
  expect(reported[0]).toBeGreaterThan(0);
  expect(reported).toEqual([...reported].sort((a, b) => b - a));
  await sort.selectOption("name");
  await expect(page.getByRole("status")).toContainText("A–Z");
  await page.getByLabel("Filter destinations").fill("KGYH");
  await page.getByRole("button", { name: /KGYH.*Donaldson/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Close dialog").click();
  await go("Aircraft comparison");
  await expect(page.getByRole("row")).toHaveCount(4);
  await go("Aircraft library");
  await expect(
    page.getByRole("heading", { name: "Fast cruiser" }),
  ).toBeVisible();
  await go("Methodology & sources");
  await expect(
    page.getByRole("heading", { name: "Runway reporting" }),
  ).toBeVisible();
});
