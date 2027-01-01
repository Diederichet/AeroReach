import { compareOrigins } from "./discovery";
self.onmessage = ({ data }: { data: Parameters<typeof compareOrigins> }) => {
  const start = performance.now();
  try {
    self.postMessage({
      comparison: compareOrigins(...data),
      ms: performance.now() - start,
    });
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : "Comparison failed.",
    });
  }
};
