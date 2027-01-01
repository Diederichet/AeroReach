/* global window, performance */
import console from "node:console";
import process from "node:process";
import { chromium } from "playwright";
const browser = await chromium.launch();
const report = { browser: browser.version(), runs: [] };
try {
  for (let trial = 1; trial <= 3; trial++) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    await p.addInitScript(() => {
      window.regionalResults = [];
      window.Worker = class extends window.Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener("message", ({ data }) => {
            if (!data.comparison) return;
            const c = data.comparison;
            window.regionalResults.push({
              workerMs: data.ms,
              roundTripMs: performance.now() - this.sent,
              denominator: c.denominator,
              budgets: c.budgets,
              shared: c.shared.length,
              partial: c.partial.length,
              origins: c.summaries.map((s) => ({
                ...s,
                unique: s.unique.length,
              })),
            });
          });
        }
        postMessage(...args) {
          this.sent = performance.now();
          super.postMessage(...args);
        }
      };
    });
    await p.route("https://tile.openstreetmap.org/**", (r) => r.abort());
    await p.goto(
      (process.argv[2] ?? "http://127.0.0.1:4173/aeroreach/") + "#explorer",
    );
    await p.getByText("Compare departure airports", { exact: true }).click();
    await p.waitForFunction(() =>
      window.regionalResults.some((r) => r.origins.length === 4),
    );
    await p.getByRole("button", { name: "Remove origin KCEU" }).click();
    await p.getByRole("button", { name: "Remove origin KAND" }).click();
    await p.waitForFunction(() =>
      window.regionalResults.some((r) => r.origins.length === 2),
    );
    report.runs.push(
      ...(
        await p.evaluate(() =>
          window.regionalResults.filter((r) => r.origins.length !== 3),
        )
      ).map((r) => ({ trial, ...r })),
    );
    await p.close();
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
