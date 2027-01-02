import { useEffect, useState } from "react";
import type { Airport } from "../domain/models";
import { questions, type StudyResult } from "../simulation/investigations";
export function Investigations({ airports }: { airports: Airport[] }) {
  const [results, setResults] = useState<StudyResult[]>();
  const [error, fail] = useState("");
  useEffect(() => {
    const worker = new Worker(
      new URL("../simulation/studies.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = ({ data }) => {
      if (data.error) fail(data.error);
      else setResults(data.result);
      worker.terminate();
    };
    worker.onerror = () =>
      fail("Study calculations could not load. Reload to retry.");
    worker.postMessage({ airports });
    return () => worker.terminate();
  }, [airports]);
  return (
    <section className="research">
      <h2>Six questions about access</h2>
      <p>
        Each study starts at Greenville Downtown with the Cessna 172S, 24 US gal
        aboard, 4 held in reserve, still air, $6/US gal and $0 hourly rental.
        One-way limits are 180 minutes and $300. Direct flights include ten
        engine-running ground minutes and five final minutes. Each study lists
        its changes.
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : !results ? (
        <p role="status">Evaluating study scenarios…</p>
      ) : (
        <div className="studies">
          {results.map((study) => {
            const max = Math.max(1, ...study.rows.map(([, n]) => n));
            return (
              <article key={study.key}>
                <h3>{questions[study.key]}</h3>
                <p>{study.method}</p>
                <table>
                  <thead>
                    <tr>
                      <th>Scenario</th>
                      <th>{study.unit}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {study.rows.map(([label, n]) => (
                      <tr key={label}>
                        <th scope="row">{label}</th>
                        <td>
                          <span
                            className="research-bar"
                            style={{
                              backgroundSize: (100 * n) / max + "% 100%",
                            }}
                          >
                            {n.toLocaleString("en-US", {
                              maximumFractionDigits: 1,
                            })}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>{study.meaning}</p>
                <p className="muted">{study.limit}</p>
                <div>
                  <a className="button primary" href={"#analysis/" + study.key}>
                    {study.key === "origin"
                      ? "Test KGMU"
                      : "Test this scenario"}
                  </a>
                  {study.key === "origin" && (
                    <a href="#analysis/athens">Test KAHN</a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
