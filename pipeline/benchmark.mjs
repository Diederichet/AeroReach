/* global window, document, performance, MutationObserver, requestAnimationFrame, fetch */
import process from "node:process";
import console from "node:console";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { buildSync } from "esbuild";

const url = process.argv[2] ?? "http://127.0.0.1:4173/aeroreach/";
const search = buildSync({
  entryPoints: ["src/domain/models.ts"],
  bundle: true,
  format: "iife",
  globalName: "airportSearch",
  write: false,
}).outputFiles[0].text;
const browser = await chromium.launch();
const results = { browser: browser.version(), runs: [] };
try {
  for (const path of process.argv.slice(3)) {
    const body = readFileSync(path),
      dataset = JSON.parse(body);
    for (let trial = 1; trial <= 3; trial++) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 960 },
      });
      await page.route("**/data/airports.json", (r) =>
        r.fulfill({ body, contentType: "application/json" }),
      );
      await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
      await page.addInitScript(() => {
        window.Worker = class extends window.Worker {
          constructor(...args) {
            super(...args);
            this.addEventListener("message", (e) => {
              if (!Array.isArray(e.data?.rows)) return;
              window.workerMs = e.data.ms;
              const received = performance.now();
              const observer = new MutationObserver(() => {
                if (
                  !document.querySelector("#summary") ||
                  !document.querySelector(".map-frame canvas")
                )
                  return;
                observer.disconnect();
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    window.readyMs = performance.now();
                    window.mapCommitMs = window.readyMs - received;
                  }),
                );
              });
              observer.observe(document.body, {
                subtree: true,
                childList: true,
              });
            });
          }
        };
      });
      await page.goto(url + "#explorer");
      await page.waitForFunction(() => Number.isFinite(window.readyMs), null, {
        timeout: 90000,
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("HeapProfiler.collectGarbage");
      const heap = await cdp.send("Runtime.getHeapUsage");
      const timing = await page.evaluate(() => ({
        readyMs: window.readyMs,
        workerMs: window.workerMs,
        mapCommitMs: window.mapCommitMs,
      }));
      await page.addScriptTag({ content: search });
      const searchMs = await page.evaluate(async () => {
        const { airports } = await (await fetch("data/airports.json")).json();
        const queries = [
          "greenville",
          "KGMU",
          "US-TN",
          "county",
          "unknown-airport",
        ];
        const start = performance.now();
        for (let i = 0; i < 5; i++)
          for (const q of queries)
            window.airportSearch.searchAirports(airports, q);
        return (performance.now() - start) / 25;
      });
      results.runs.push({
        path,
        trial,
        count: dataset.airports.length,
        bytes: body.length,
        gzipBytes: gzipSync(body).length,
        ...timing,
        searchMs,
        heapBytes: heap.usedSize,
      });
      await page.close();
    }
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
