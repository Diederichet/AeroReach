import {
  billingBases,
  costModes,
  defaultEconomics,
  type Economics,
  feeLabels,
  type Trip,
} from "../domain/trip";
import type { ExpenseReport } from "../simulation/expenses";
import type { Result } from "../simulation/trip";
export function Amount({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min="0"
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
}
export function CostEditor({
  value = defaultEconomics,
  change,
}: {
  value?: Economics;
  change: (e: Economics) => void;
}) {
  const patch = (v: Partial<Economics>) => change({ ...value, ...v });
  return (
    <section className="panel content">
      <h2 id="edit-costs" tabIndex={-1}>
        Travel costs
      </h2>
      <p>
        Rates and fees are scenario inputs, not airport quotes. The starting
        fuel price of USD 6/US gal is illustrative.
      </p>
      <div className="inputs">
        <label>
          Aircraft cost model
          <select
            value={value.mode}
            onChange={(e) =>
              patch({ mode: e.target.value as Economics["mode"] })
            }
          >
            {costModes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <Amount
          label="Travelers (people)"
          value={value.travelers}
          onChange={(travelers) => patch({ travelers })}
        />
        {value.mode !== "Fuel only" && (
          <>
            <Amount
              label="Hourly rate (USD/h)"
              value={value.hourlyUsd}
              onChange={(hourlyUsd) => patch({ hourlyUsd })}
            />
            <label>
              Billing basis
              <select
                value={value.basis}
                onChange={(e) =>
                  patch({ basis: e.target.value as Economics["basis"] })
                }
              >
                {billingBases.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            {value.basis === "Specified hours" && (
              <Amount
                label="Billable hours (h)"
                value={value.hours}
                onChange={(hours) => patch({ hours })}
              />
            )}
          </>
        )}
      </div>
      {value.mode === "Wet rental" ? (
        <p>
          Fuel is included. Only stop purchases you pay for, less any
          reimbursement you enter, are added.
        </p>
      ) : value.mode === "Operating costs" ? (
        <p>
          Enter a non-fuel operating rate; consumed fuel is valued separately.
        </p>
      ) : null}
    </section>
  );
}
const currency = (n: number) => "USD " + n.toFixed(2);
export function Bars({
  rows,
  unit,
}: {
  rows: [string, number][];
  unit: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <dl className="breakdown">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <meter aria-label={label} value={value} max={max} />{" "}
            {value.toFixed(2)} {unit}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function CostReport({
  trip,
  r,
  cost,
}: {
  trip: Trip;
  r: Result;
  cost: ExpenseReport;
}) {
  const e = trip.economics ?? defaultEconomics;
  return (
    <section className="panel content">
      <h2>Expense estimate</h2>
      <div className="profile-grid">
        {[
          ["Total trip cost", currency(cost.totalUsd)],
          ["Net cash expenditure", currency(cost.cashUsd)],
          ["Per traveler", currency(cost.perTraveler)],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <h3>{v}</h3>
          </div>
        ))}
      </div>
      <p>
        {e.mode} · {cost.billedHours.toFixed(2)} billed hours ·{" "}
        {cost.perNm === null
          ? "No modeled distance"
          : currency(cost.perNm) + " / modeled NM"}{" "}
        ·{" "}
        {cost.perDestination === null
          ? "No destination away from origin"
          : currency(cost.perDestination) + " / distinct destination"}
      </p>
      <Bars
        unit="USD"
        rows={Object.entries(cost.categories).map(([k, v]) => [
          k === "fuel"
            ? e.mode === "Wet rental"
              ? "Unreimbursed fuel payments"
              : "Fuel consumed"
            : k === "aircraft"
              ? "Aircraft charge"
              : feeLabels[k as keyof typeof feeLabels],
          v,
        ])}
      />
      <p>
        Fuel bought: {currency(r.expenditure)} · reimbursed:{" "}
        {currency(cost.reimbursedUsd)}. Cash includes purchases rather than the
        value of fuel burned.
      </p>
    </section>
  );
}
