"use client";

import Link from "next/link";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFleet } from "@/components/shell/fleet-context";
import { evaluation } from "@/lib/fleet";
import { formatPercent, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/cn";

const tone: Record<string, string> = {
  stable: "text-emerald border-emerald/30 bg-emerald/10",
  watch: "text-amber border-amber/30 bg-amber/10",
  critical: "text-crimson border-crimson/30 bg-crimson/10",
};

export default function CommandPage() {
  const { summaries, selected, summary, select } = useFleet();
  const chart = selected.history.map((point) => ({
    t: formatTimestamp(point.timestamp).slice(0, 6),
    winding: point.winding,
    load: point.load,
    risk: point.risk,
  }));

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">Operations / Fleet</p>
          <h1 className="mt-2 text-3xl md:text-4xl">Transformer control room</h1>
        </div>
        <p className="max-w-md text-sm leading-6 text-muted">
          Structural 24-hour risk is rolled forward from the last observed state. The predictive score is a separate logistic model of failure within 24 hours. They answer different questions.
        </p>
      </header>
      <div className="mt-6 grid gap-4 lg:grid-cols-[255px_minmax(0,1fr)]">
        <div className="panel max-h-[760px] overflow-auto p-2">
          <h2 className="border-b border-line px-3 py-2 text-sm font-semibold">Fleet roster</h2>
          <p className="px-3 py-2 text-xs text-muted">Modeled 24-hour failure risk</p>
          {summaries.map((item) => (
            <button
              key={item.unit.id}
              onClick={() => select(item.unit.id)}
              aria-pressed={item.unit.id === selected.id}
              className={cn("mb-1 w-full rounded-md px-3 py-3 text-left", item.unit.id === selected.id ? "border-l-2 border-amber bg-panel2" : "hover:bg-white/5")}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{item.unit.name}</span>
                <span className={cn("rounded-full border px-2 py-0.5 text-[11px] uppercase", tone[item.status])}>{item.status}</span>
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted">
                <span>{item.unit.id} · {item.unit.kv} kV</span>
                <span className="mono">{formatPercent(item.mean)}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-cyan" style={{ width: `${Math.min(100, item.mean * 100)}%` }} />
              </div>
            </button>
          ))}
        </div>
        <section className="space-y-4">
          <div className="panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="kicker">{selected.id} · {selected.region}</p>
                <h2 className="mt-1 text-3xl">{selected.name}</h2>
                <p className="text-sm text-muted">{selected.substation} · commissioned {selected.commissioned} · age {selected.ageYears.toFixed(1)} years</p>
              </div>
              <div className="flex gap-2">
                <Link className="rounded-md bg-amber px-4 py-2 text-sm font-medium text-ink" href={`/simulate?unit=${selected.id}`}>Simulate</Link>
                <Link className="rounded-md border border-white/15 px-4 py-2 text-sm" href={`/optimize?unit=${selected.id}`}>Optimize</Link>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Metric label="Structural 24h risk" value={formatPercent(summary.mean)} hint="Mean over 8 shared-noise rollouts" />
              <Metric label="Predictive P(fail in 24h)" value={formatPercent(summary.predictive)} hint="Deployed logistic regression" />
              <Metric label="Hourly structural risk" value={formatPercent(selected.state.failure_probability)} hint="Risk equation at the last hour" />
            </div>
          </div>
          <div className="panel h-72 overflow-hidden p-4">
            <p className="kicker px-2">Last 72 hours · winding temperature and load</p>
            <ResponsiveContainer width="100%" height="86%">
              <AreaChart data={chart}>
                <XAxis dataKey="t" hide />
                <YAxis yAxisId="temperature" stroke="#efbc69" fontSize={11} unit="°" width={40} />
                <YAxis yAxisId="load" orientation="right" stroke="#a8cbbc" fontSize={11} unit="%" width={40} />
                <Tooltip contentStyle={{ background: "#0c121c", border: "1px solid rgba(168,196,230,0.2)" }} />
                <Area yAxisId="temperature" dataKey="winding" name="Winding °C" stroke="#efbc69" fill="#efbc6922" />
                <Area yAxisId="load" dataKey="load" name="Load %" stroke="#a8cbbc" fill="#a8cbbc18" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel p-5">
              <p className="kicker">Fleet-level evidence</p>
              <ul className="mt-3 space-y-2 text-sm">
                {evaluation.effects.map((effect) => (
                  <li key={effect.id} className="flex items-center justify-between gap-3 border-b border-white/5 py-2">
                    <span>{effect.label}</span>
                    <Verdict verdict={effect.verdict} />
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-5 text-muted">These verdicts are estimated on the held-out window for the whole fleet. They are not a diagnosis of {selected.name} alone.</p>
            </div>
            <div className="panel p-5">
              <p className="kicker">Recent events</p>
              {selected.recentEvents.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No maintenance, overload, failure, or cooling-degradation events in the recent window.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {selected.recentEvents.slice().reverse().map((event, index) => (
                    <li key={`${event.timestamp}-${event.type}-${index}`} className="flex justify-between gap-3">
                      <span className="capitalize">{event.type.replaceAll("_", " ")}</span>
                      <span className="text-muted">{formatTimestamp(event.timestamp)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-md bg-white/5 p-4">
      <div className="kicker">{label}</div>
      <div className="mono mt-2 text-3xl">{value}</div>
      <div className="mt-1 text-xs text-muted">{hint}</div>
    </div>
  );
}

function Verdict({ verdict }: { verdict: string }) {
  const label = verdict.replaceAll("-", " ");
  const critical = verdict.includes("not-causal") || verdict.includes("confounded");
  return <span className={cn("rounded-full border px-2 py-0.5 text-[11px] uppercase", critical ? "border-violet/40 text-violet" : "border-white/15 text-muted")}>{label}</span>;
}
