"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { simulatorQuery } from "@/lib/causal/optimize";
import {
  INCIDENT,
  actionKey,
  actionStatus,
  buildIncident,
  heldTarget,
  nextVisible,
  tx07Series,
  type IncidentView,
} from "@/lib/causal/incident";
import { WINDOW_SCREEN, type ScreenEdge } from "@/lib/causal/window-screen";
import { formatCredits, formatPercent, formatTimestamp } from "@/lib/format";

export function IncidentPanel() {
  const target = useMemo(() => heldTarget(tx07Series), []);
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState<number>(INCIDENT.initialHours);
  const [previous, setPrevious] = useState<IncidentView | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const view = useMemo(
    () => (open ? buildIncident(tx07Series, visible, target, previous?.screen.edges ?? null) : null),
    [open, visible, target, previous],
  );
  const status = view ? actionStatus(previous?.plan ?? null, view.plan, view.advice.feasible) : "initial";
  const edges = view
    ? view.linkChanges
      ? [...view.linkChanges.appeared, ...view.linkChanges.disappeared, ...view.linkChanges.persisted]
      : view.screen.edges
    : [];
  const selected = edges.find((edge) => edgeKey(edge) === selectedKey) ?? edges[0] ?? null;
  const gap = view ? view.plan.meanRisk - view.target : 0;

  function advance() {
    if (!view || view.atEnd) return;
    setPrevious(view);
    setSelectedKey(null);
    setVisible((hours) => nextVisible(hours));
  }

  function reset() {
    setPrevious(null);
    setSelectedKey(null);
    setVisible(INCIDENT.initialHours);
  }

  return (
    <section className="mt-4" aria-labelledby="incident-heading">
      <h2 id="incident-heading" className="text-lg">Inspect the incident</h2>
      <p className="mt-2 text-sm leading-6 text-muted">
        TX-07 committed record. The first view shows 168 hours. Advance reveals the next actual 24 hours. Discovery uses only the latest 168 visible hours. The action is a separate 6-hour structural search from the latest visible state.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="choice" aria-pressed={open} onClick={() => setOpen(true)}>Inspect the incident</button>
        <button type="button" className="choice" onClick={advance} disabled={!view || view.atEnd}>Advance 24 hours</button>
        <button type="button" className="choice" onClick={reset}>Reset incident</button>
      </div>
      {view && <div className="panel rise-in mt-3 p-4" aria-live="polite">
        <p className="kicker">Visible record · {view.visibleHours} of {tx07Series.length} hours</p>
        <p className="mt-1 text-sm">{formatTimestamp(view.rangeStart)} – {formatTimestamp(view.rangeEnd)}</p>
        <p className="mt-2 text-sm text-muted">Discovery window {formatTimestamp(view.windowStart)} – {formatTimestamp(view.windowEnd)}. {WINDOW_SCREEN.name}. Aligned hours {view.screen.n}. {view.screen.status === "insufficient" ? "Insufficient data for a screen." : `${view.screen.edges.length} candidate links.`}</p>
        {view.screen.constantVariables.length > 0 && (
          <p className="mt-1 text-sm text-muted">Constant in this window, so unused as a varying input: {view.screen.constantVariables.join(", ")}.</p>
        )}
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Metric label="Load" value={`${view.latest.load_pct.toFixed(1)}%`} />
          <Metric label="Winding" value={`${view.latest.winding_temp_c.toFixed(1)}°C`} />
          <Metric label="Voltage" value={view.latest.voltage_fluctuation_pct.toFixed(2)} />
          <Metric label="Last-hour structural" value={formatPercent(view.latest.failure_probability)} />
        </dl>

        <h3 className="mt-4 text-base">Candidate links</h3>
        {view.linkChanges ? (
          <p className="mt-1 text-sm">
            Appeared {view.linkChanges.appeared.length}. Disappeared {view.linkChanges.disappeared.length}. Persisted {view.linkChanges.persisted.length}.
            {view.linkChanges.appeared.length + view.linkChanges.disappeared.length === 0 ? " No links changed in this step. That is a valid result." : ""}
          </p>
        ) : (
          <p className="mt-1 text-sm">First window. There is no previous window to compare.</p>
        )}
        <div className="mt-2 flex max-h-36 flex-wrap gap-1 overflow-auto" role="group" aria-label="Candidate links">
          {edges.map((edge) => {
            const key = edgeKey(edge);
            return (
              <button key={key} type="button" className="choice" aria-pressed={selected ? edgeKey(selected) === key : false} onClick={() => setSelectedKey(key)}>
                {edge.source.replaceAll("_", " ")} → {edge.target.replaceAll("_", " ")}
              </button>
            );
          })}
        </div>
        {selected && (
          <p className="mt-2 text-sm text-muted">
            Lag {selected.lag}. Partial correlation {selected.partialR.toFixed(3)}. Fisher p {selected.p.toExponential(2)}. Usable observations {selected.n}. This is a partial correlation, not an intervention effect.
          </p>
        )}
        <p className="mt-2 text-sm text-muted">{WINDOW_SCREEN.limitations[2]} The offline weekly replay in the causal lab is a separate Python fit on disjoint weeks.</p>

        <h3 className="mt-4 text-base">Affordable response at this hour</h3>
        <p className="mt-1 text-sm">
          <Status status={status} previous={previous} current={view} />
        </p>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Metric label={view.advice.feasible ? "Recommended action" : "Best in budget"} value={planLabel(view.plan)} />
          <Metric label="6-hour structural risk" value={formatPercent(view.plan.meanRisk)} />
          <Metric label="Planning cost" value={formatCredits(view.plan.cost)} />
          <Metric label={gap > 0 ? "Remaining gap" : "Inside target by"} value={points(Math.abs(gap))} />
        </dl>
        {previous && (
          <p className="mt-2 text-sm text-muted">
            Previous action {planLabel(previous.plan)}, 6-hour risk {formatPercent(previous.plan.meanRisk)}, {formatCredits(previous.plan.cost)}.
          </p>
        )}
        <p className="mt-2 text-sm leading-6 text-muted">
          Horizon {INCIDENT.horizon} hours. Budget {formatCredits(INCIDENT.budget)}. Target held at {formatPercent(view.target)} from the first visible hour. Load cut at most 30%. Cooling allowed. Maintenance excluded: the six-hour crew delay applies to the action, not to a later week of the record. Seed {INCIDENT.seedSalt}, {INCIDENT.draws} draws, held fixed across advances. Hour index {view.latest.hourIndex}. {view.advice.reason}
        </p>
        <p className="mt-2 text-sm">
          <Link className="underline" href={simulatorQuery("TX-07", view.plan, INCIDENT.horizon)}>Compare this plan in the simulator</Link>
          <span className="text-muted"> · 6-hour horizon.</span>
        </p>
        {view.atEnd && <p className="mt-2 text-sm">End of the committed record. Advance is unavailable until reset.</p>}
      </div>}
    </section>
  );
}

function Status({ status, previous, current }: { status: ReturnType<typeof actionStatus>; previous: IncidentView | null; current: IncidentView }) {
  if (status === "infeasible") {
    const changed = previous && actionKey(previous.plan) !== actionKey(current.plan);
    return <span>Infeasible target. Best affordable plan {changed ? "changed" : previous ? "is unchanged" : "is shown"} and the remaining gap is the shortfall.</span>;
  }
  if (status === "changed") return <span>Action changed.</span>;
  if (status === "unchanged") return <span>Remained appropriate.</span>;
  return <span>Current action for the first visible hour.</span>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd className="mono mt-1">{value}</dd>
    </div>
  );
}

function planLabel(plan: { loadScale: number; coolingDelta: number; maintenance: boolean }) {
  const parts = [];
  if (plan.loadScale < 0.999) parts.push(`load ${Math.round(plan.loadScale * 100)}%`);
  if (plan.coolingDelta > 0) parts.push(`cooling +${plan.coolingDelta.toFixed(2)}`);
  if (plan.maintenance) parts.push("maintenance");
  return parts.length ? parts.join(" · ") : "No intervention";
}

function points(delta: number) {
  const value = delta * 100;
  const digits = Math.abs(value) >= 0.05 ? 1 : 3;
  return `${value.toFixed(digits)} pp`;
}

function edgeKey(edge: ScreenEdge) {
  return `${edge.source}|${edge.target}|${edge.lag}|${edge.directed ? 1 : 0}`;
}
