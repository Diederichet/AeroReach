import { readFileSync } from "node:fs";
import type { Snapshot } from "../../src/domain/models";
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
  await expect(dialog.getByRole("cell", { name: "05 / 23" })).toBeVisible();
  await dialog.getByText("Access, services and fees", { exact: true }).click();
  await expect(
    dialog.locator("dt").filter({ hasText: "Operating hours" }).locator("+ dd"),
  ).toHaveText("Unknown");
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
  await page
    .getByText("Cruise-only baseline explorer", { exact: true })
    .click();
  const baseline = page.locator("details").filter({
    has: page.getByText("Cruise-only baseline explorer", { exact: true }),
  });
  const sort = baseline.getByLabel("Sort by");
  const distances = () =>
    page.locator(".results .airport-row b").allTextContents();
  const nearest = (await distances())[0];
  await baseline.getByRole("button", { name: "Next", exact: true }).click();
  await sort.selectOption("furthest");
  await expect(
    baseline.getByRole("button", { name: "Previous" }),
  ).toBeDisabled();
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
  await expect(baseline.getByRole("status")).toContainText("A–Z");
  await baseline.getByLabel("Filter destinations").fill("KGYH");
  await baseline.getByRole("button", { name: /KGYH.*Donaldson/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Close dialog").click();
  await go("Aircraft comparison");
  await page
    .getByLabel("Comparison mode")
    .selectOption("Simplified cruise only");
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
test("builds, reorders, saves and restores a multi-leg itinerary", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Open trip simulator" }).click();
  await page.getByRole("button", { name: "Add destination" }).click();
  await page.getByLabel("Search airports").fill("KCEU");
  await page.getByRole("button", { name: /KCEU.*Oconee/ }).click();
  await page.getByRole("button", { name: "Move up" }).last().click();
  await page.getByLabel("Return to departure").check();
  await page.getByLabel("Purchase at KCEU").selectOption("quantity");
  await page.getByLabel("Purchase quantity").fill("5");
  await page.getByLabel("Itinerary name").fill("Weekend circuit");
  await page.getByRole("button", { name: "Save itinerary" }).click();
  await page.reload();
  await page.getByLabel("Load itinerary").selectOption("Weekend circuit");
  await expect(page.getByLabel("Purchase quantity")).toHaveValue("5");
  await expect(page.getByLabel("Return to departure")).toBeChecked();
  await expect(
    page.getByRole("button", { name: /Destination KCEU/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Leg results" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("aeroreach-trip.csv");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("edits, duplicates and resets a local aircraft without changing the preset", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Open trip simulator" }).click();
  await page.getByText("Edit aircraft profile", { exact: true }).click();
  await page.getByRole("button", { name: "Duplicate profile" }).click();
  await page.getByLabel("variant", { exact: true }).fill("Weekend trainer");
  await page.getByLabel("Cruise TAS (kt)", { exact: true }).fill("108");
  await page.getByRole("button", { name: "Save custom profile" }).click();
  await page.reload();
  await page
    .getByRole("combobox", { name: "Aircraft profile", exact: true })
    .selectOption({ label: "Cessna 172S · Weekend trainer" });
  await page.getByText("Edit aircraft profile", { exact: true }).click();
  await expect(page.getByLabel("Cruise TAS (kt)", { exact: true })).toHaveValue(
    "108",
  );
  await page.getByRole("button", { name: "Reset to base values" }).click();
  await expect(page.getByLabel("Cruise TAS (kt)", { exact: true })).toHaveValue(
    "114",
  );
});

test("recovers from an empty quantity and retains the pre-purchase reserve warning", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Open trip simulator" }).click();
  await page.getByLabel("Assumed reserve (US gal)").fill("20");
  const purchase = page.getByLabel("Purchase at KAVL");
  await purchase.selectOption("quantity");
  await page.getByLabel("Purchase quantity").fill("");
  await expect(page.getByRole("alert")).toContainText("purchase quantity");
  await purchase.selectOption("full");
  await expect(page.getByRole("alert")).toContainText("below assumed reserve");
  await expect(page.getByLabel("End of stop")).toHaveAttribute("value", "53");
  await page.getByRole("button", { name: "Save itinerary" }).click();
  await expect(page.getByText("Saved in this browser.")).toBeVisible();
});
test("shares the modeled explorer scenario and transfers its round trip", async ({
  page,
}) => {
  await page.goto("./#explorer");
  await expect(
    page.getByRole("heading", { name: "Within modeled limits from KGMU" }),
  ).toBeVisible();
  await page.getByLabel("Travel direction").selectOption("true");
  await page.getByLabel("Wind speed (kt)").fill("12");
  await page.getByLabel("Round-trip destination dwell (min)").fill("42");
  await page.getByRole("button", { name: "Apply scenario" }).click();
  await page.reload();
  await expect(page.getByLabel("Wind speed (kt)")).toHaveValue("12");
  await page.getByLabel("Show results").selectOption("within");
  const count = await page
    .getByText("Airports", { exact: true })
    .locator("..")
    .locator("h3")
    .innerText();
  await expect(
    page.getByText(new RegExp("^" + count + " matching records")),
  ).toBeVisible();
  await expect(page.getByText(/Airports beyond these regions/)).toBeVisible();
  await page.getByLabel("Filter destinations").fill("KAVL");
  await page.getByRole("button", { name: /KAVL · Asheville/ }).click();
  await expect(
    page
      .getByText("KAVL · Asheville Regional Airport", { exact: true })
      .first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open selected trip in Trip Simulator" })
    .click();
  await expect(page.getByLabel("Return to departure")).toBeChecked();
  await expect(
    page.getByRole("button", { name: /Departure KGMU/ }),
  ).toBeVisible();
  await expect(page.getByLabel("Wind speed (kt)")).toHaveValue("12");
  await expect(
    page.getByRole("button", { name: /Destination KAVL/ }),
  ).toBeVisible();
});

test("selects an evaluated airport on the map and compares aircraft without losing selection", async ({
  page,
}) => {
  await page.goto("./#explorer");
  await page
    .getByRole("combobox", { name: "Airport type", exact: true })
    .selectOption("large_airport");
  await page.getByRole("button", { name: "Apply scenario" }).click();
  await page.getByLabel("60 min contour", { exact: true }).check();
  const inventory: Snapshot = JSON.parse(
    readFileSync("public/data/airports.json", "utf8"),
  );
  const airports = inventory.airports;
  const count = airports.filter(
    (a) => a.type === "large_airport" && a.ident !== "KGMU",
  ).length;
  await expect(
    page.getByText(count + " matching records · " + count + " evaluated"),
  ).toBeVisible();
  const map = page.locator(".leaflet-container");
  await map.scrollIntoViewIfNeeded();
  // Leaflet's initial view uses Web Mercator at zoom 6, centered on KGMU.
  function project(ident: string) {
    const a = airports.find((a) => a.ident === ident)!;
    const scale = 256 * 2 ** 6;
    return {
      x: (scale * a.lon) / 360,
      y:
        (-scale * Math.asinh(Math.tan((a.lat * Math.PI) / 180))) /
        (2 * Math.PI),
    };
  }
  const from = project("KGMU"),
    to = project("KATL"),
    box = (await map.boundingBox())!;
  await map.click({
    position: {
      x: box.width / 2 + to.x - from.x,
      y: box.height / 2 + to.y - from.y,
    },
  });
  await expect(page.locator("#reach-selection")).toContainText("KATL");
  await page.getByLabel("Compare aircraft").selectOption("182T");
  await expect(
    page.getByText(/airports within the same limits, compared with/),
  ).toBeVisible();
  await expect(page.locator("#reach-selection")).toContainText("KATL");
});

test("opens all five experiments with matching assumptions and refreshes nested links", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./#overview");
  await page.getByText("Try five examples", { exact: false }).click();
  await page.getByText("Explore three hours").click();
  await expect(page.locator("#summary")).toBeVisible();
  await expect(page.getByText("1,349", { exact: true })).toBeVisible();
  await page.goto("./#insights");
  await page.getByText("Explore west wind").click();
  await page.reload();
  await expect(page.getByLabel("Wind speed (kt)")).toHaveValue("25");
  await expect(page.getByText("1,258", { exact: true })).toBeVisible();
  for (const [label, profile, visit] of [
    ["Load Archer", "PA-28-181", "0"],
    ["Load 172S", "172S", "0"],
    ["Load three legs", "172S", "10"],
    ["Load longer stops", "172S", "40"],
  ] as const) {
    await page.goto("./#insights");
    await page.getByRole("button", { name: label }).click();
    await expect(
      page.getByRole("combobox", { name: "Aircraft profile", exact: true }),
    ).toHaveValue(profile);
    await expect(page.getByText(/Regional atlas: Natural Earth/)).toContainText(
      visit === "0" ? "KGMU → KAHN" : "KGMU → KCAE → KAHN → KGMU",
    );
    if (visit !== "0")
      await expect(page.getByLabel(/Meals or sightseeing/).first()).toHaveValue(
        visit,
      );
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBeTruthy();
  }
  expect(errors).toEqual([]);
});
test("keeps a legacy itinerary editable when its departure has left the inventory", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Open trip simulator" }).click();
  await page.getByRole("button", { name: "Save itinerary" }).click();
  await page.evaluate(() => {
    const key = "aeroreach.trip-library.v2";
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.version = 1;
    const s = saved.trips[0];
    s.name = "Legacy trip";
    s.trip.departure = "NO-LONGER-HERE";
    s.profile.version = 1;
    delete s.profile.climbFpm;
    delete s.profile.descentFpm;
    delete s.profile.evidence;
    s.profile.cruiseKt = 101;
    localStorage.setItem("aeroreach.trip-library.v1", JSON.stringify(saved));
    localStorage.removeItem(key);
  });
  await page.reload();
  await page.getByLabel("Load itinerary").selectOption("Legacy trip");
  await expect(page.getByRole("alert")).toContainText(
    "Select a replacement airport",
  );
  await page.getByRole("button", { name: /Departure NO-LONGER-HERE/ }).click();
  await page.getByLabel("Search airports").fill("KLQK");
  await page.getByRole("button", { name: /KLQK.*Pickens/ }).click();
  await page.getByText("Edit aircraft profile", { exact: true }).click();
  await expect(page.getByLabel("Cruise TAS (kt)", { exact: true })).toHaveValue(
    "101",
  );
  await expect(page.getByLabel("Modeled climb rate")).toHaveValue("500");
  await page.getByLabel("Modeled descent rate").fill("750");
  await page.getByRole("button", { name: "Save itinerary" }).click();
  await expect(
    page.getByText("Saved in this browser.", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => !!localStorage.getItem("aeroreach.trip-library.v1"),
    ),
  ).toBe(true);
});
test("edits a turnaround, prices a rental and round-trips a saved scenario", async ({
  page,
}, info) => {
  await page.goto("./#trip");
  await page.getByLabel("Load example").selectOption("Lunch trip");
  const first = page.getByRole("group", {
    name: "Arrival stop 1",
    exact: true,
  });
  await first.getByText("Stop activities", { exact: true }).click();
  await first.getByLabel("Turnaround preset").selectOption("Sightseeing stop");
  await first.getByLabel("Meals or sightseeing").fill("75");
  await expect(first.getByLabel("Turnaround preset")).toHaveValue(
    "Custom stop",
  );
  await first.getByRole("button", { name: "Insert before" }).click();
  await page.getByLabel("Search airports").fill("KLQK");
  await page.getByRole("button", { name: /KLQK.*Pickens/ }).click();
  await first.getByRole("button", { name: "Duplicate stop" }).click();
  await first.getByRole("button", { name: "Remove", exact: true }).click();
  const second = page.getByRole("group", {
    name: "Arrival stop 2",
    exact: true,
  });
  if (info.project.name === "desktop")
    await first.locator(".drag-stop").dragTo(second.locator(".drag-stop"));
  else await first.getByRole("button", { name: "Move down" }).click();
  await expect(
    first.getByRole("button", { name: /Destination KAHN/ }),
  ).toBeVisible();
  await page.getByLabel("Aircraft cost model").selectOption("Dry rental");
  await page.getByLabel("Hourly rate").fill("120");
  await page.getByLabel("Billing basis").selectOption("Specified hours");
  await page.getByLabel("Billable hours").fill("2");
  await page.getByLabel("Timeline clock").selectOption("Leg destination local");
  await expect(
    page.getByText(/GMT-4.*America\/New_York/).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Duplicate trip", exact: true })
    .click();
  await page.getByLabel("Itinerary name").fill("Edited circuit");
  await page.getByRole("button", { name: "Rename saved trip" }).click();
  await page.getByLabel("Search saved trips").fill("Edited");
  await expect(page.getByLabel("Load itinerary").locator("option")).toHaveCount(
    2,
  );
  const promise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export saved entry" }).click();
  const download = await promise;
  await page.getByLabel("Import scenario JSON").setInputFiles({
    name: "circuit.json",
    mimeType: "application/json",
    buffer: readFileSync((await download.path())!),
  });
  await expect(page.getByText("Imported as Edited circuit (2).")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete saved trip" }).click();
  await expect(page.getByLabel("Load itinerary").locator("option")).toHaveCount(
    2,
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-only")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Travel costs", exact: true }),
  ).not.toBeVisible();
});
test("requires one reported runway for a combined destination filter", async ({
  page,
}) => {
  await page.goto("./#explorer");
  await page.getByLabel("Minimum reported runway length (ft)").fill("4000");
  await page
    .getByRole("combobox", { name: "Reported runway surface", exact: true })
    .selectOption("GRS");
  await page.getByRole("button", { name: "Apply scenario" }).click();
  await page.getByLabel("Filter destinations").fill("KSMS");
  const row = page.getByRole("row").filter({ hasText: "KSMS" });
  await expect(row).toContainText("Within limits");
  await page.getByLabel("Require length and surface").check();
  await page.getByRole("button", { name: "Apply scenario" }).click();
  await expect(row).toContainText("No single reported non-closed runway");
  await page.reload();
  await expect(page.getByLabel("Require length and surface")).toBeChecked();
});
test("shares filtered records across views and saves a manually tagged alternative", async ({
  page,
}) => {
  await page.goto("./#explorer");
  await page.getByLabel("New collection name").fill("Weekend list");
  await page.getByRole("button", { name: "Create collection" }).click();
  await page.getByLabel("Filter destinations").fill("KAVL");
  await expect(page.getByText(/^1 matching records/)).toBeVisible();
  const mode = page.getByRole("combobox", {
    name: "Presentation",
    exact: true,
  });
  await mode.selectOption("Discovery cards");
  const card = page.getByRole("article").filter({ hasText: "KAVL" });
  await expect(card).toContainText("1 within limits / 1 shown");
  await card.getByRole("button").click();
  await page.getByRole("button", { name: "Bookmark in Weekend list" }).click();
  await mode.selectOption("Geographic map");
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.locator("#reach-selection")).toContainText("KAVL");
  await mode.selectOption("Airport table");
  await expect(page.getByRole("row").filter({ hasText: "KAVL" })).toHaveCount(
    1,
  );
  await page.reload();
  await page.getByLabel("Bookmarked airports only").check();
  await expect(page.getByText(/^1 matching records/)).toBeVisible();
  await page
    .getByRole("combobox", { name: "Active collection" })
    .selectOption({ label: "Weekend list" });
  const saved = page.locator("details").filter({
    has: page
      .getByText("KAVL · Asheville Regional Airport", { exact: true })
      .locator("xpath=self::summary"),
  });
  await saved.locator("summary").click();
  await saved.getByLabel("Bookmark tags").fill("lunch, friends");
  await saved.getByLabel("Bookmark notes").fill("Ask about a ride");
  await saved.getByRole("button", { name: "Save bookmark details" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export collection JSON" }).click();
  const exported = JSON.parse(
    readFileSync((await (await download).path())!, "utf8"),
  );
  expect(exported.collections[0].entries[0].tags).toEqual(["lunch", "friends"]);
  await saved.getByRole("button", { name: "Append to open itinerary" }).click();
  await expect(
    page.getByRole("button", { name: /Destination KAVL/ }),
  ).toHaveCount(2);
});
test("compares departures on an identical filtered universe", async ({
  page,
}) => {
  await page.goto("./#explorer");
  await page.getByLabel("Filter destinations").fill("KAVL");
  await page.getByText("Compare departure airports", { exact: true }).click();
  await expect(page.getByText(/Common denominator: 1 evaluated/)).toBeVisible();
  const summary = page.getByRole("region", { name: "Origin comparison" });
  await expect(summary.getByRole("row")).toHaveCount(5);
  await expect(summary).toContainText("KGYH");
  await page.getByRole("button", { name: "Remove origin KAND" }).click();
  await expect(summary.getByRole("row")).toHaveCount(4);
  await page.getByRole("button", { name: "Add comparison origin" }).click();
  await page.getByLabel("Search airports").fill("KAVL");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /KAVL.*Asheville/ })
    .click();
  await expect(page.getByText(/Common denominator: 0 evaluated/)).toBeVisible();
});

test("compares aircraft, reopens assumptions and evaluates common budgets", async ({
  page,
}) => {
  await page.goto("./#comparison");
  await expect(
    page.getByRole("rowheader", { name: "Final reserve margin (US gal)" }),
  ).toBeVisible();
  await page.getByLabel("Shared starting fuel (US gal)").fill("100");
  await expect(
    page.getByText("Starting fuel outside usable capacity.").first(),
  ).toBeVisible();
  await page.getByLabel("Starting fuel policy").selectOption("Full tanks");
  await page.getByLabel("Comparison mode").selectOption("Assumptions");
  await page.getByRole("button", { name: "Duplicate comparison" }).click();
  await page.reload();
  await page
    .getByLabel("Open saved comparison")
    .selectOption("My comparison (2)");
  await expect(page.getByLabel("Comparison mode")).toHaveValue("Assumptions");
  await page.getByLabel("Comparison mode").selectOption("Accessibility");
  await expect(
    page.getByRole("rowheader", { name: "Qualifying airports", exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByRole("heading", { name: "Reachability contours" }),
  ).toBeVisible();
});
