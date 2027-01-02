import type { Airport } from "../domain/models";
import { studies } from "./studies";
import { investigations } from "./investigations";
import { sweep, type Experiment } from "./sensitivity";
type Request = Airport[] | { airports: Airport[]; experiment?: Experiment };
self.onmessage = ({ data }: { data: Request }) => {
  if (Array.isArray(data)) {
    self.postMessage(studies(data));
    return;
  }
  try {
    self.postMessage({
      result: data.experiment
        ? sweep(data.experiment, data.airports)
        : investigations(data.airports),
    });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Analysis unavailable.",
    });
  }
};
