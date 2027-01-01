import { compareOrigins } from "./discovery";
import { analyze } from "./intelligence";
self.onmessage = ({
  data,
}: {
  data:
    | Parameters<typeof compareOrigins>
    | { aircraft: Parameters<typeof analyze> };
}) => {
  const start = performance.now();
  try {
    if ("aircraft" in data) {
      self.postMessage({ results: analyze(...data.aircraft) });
      return;
    }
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
