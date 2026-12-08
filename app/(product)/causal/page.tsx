"use client";

import { useMemo, useState } from "react";
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useFleet } from "@/components/shell/fleet-context";
import { ABSENT_EDGES, GRAPH_NODES, STRUCTURAL_EDGES, nodeById } from "@/lib/causal/graph";
import replay from "@/artifacts/discovery-replay.json";
import { evaluation } from "@/lib/fleet";
import { formatPercent } from "@/lib/format";

type Mode = "structural" | "discovered" | "overlay";

const stateValue: Record<string, (state: Record<string, number>, age: number) => string> = {
  equipment_age_years: (_state, age) => `${age.toFixed(1)} y`,
  ambient_temp_c: (state) => `${state.ambient_temp_c.toFixed(1)}°C`,
  grid_stress: (state) => state.grid_stress.toFixed(2),
  load_pct: (state) => `${state.load_pct.toFixed(1)}%`,
  maintenance_event: (state) => state.maintenance_event ? "yes" : "no",
  voltage_fluctuation_pct: (state) => state.voltage_fluctuation_pct.toFixed(2),
  overload_event: (state) => state.overload_event ? "yes" : "no",
  cooling_efficiency: (state) => state.cooling_efficiency.toFixed(2),
  winding_temp_c: (state) => `${state.winding_temp_c.toFixed(1)}°C`,
  oil_moisture_ppm: (state) => state.oil_moisture_ppm.toFixed(1),
  oil_temp_c: (state) => `${state.oil_temp_c.toFixed(1)}°C`,
  insulation_health: (state) => state.insulation_health.toFixed(1),
  failure_probability: (state) => formatPercent(state.failure_probability),
};

export default function CausalPage() {
  const { selected } = useFleet();
  const [mode, setMode] = useState<Mode>("structural");
  const [selectedNode, setSelectedNode] = useState("failure_probability");
  const [windowIndex, setWindowIndex] = useState(-1);
  const snapshot = mode === "discovered" ? replay[windowIndex] : undefined;
  const discoveryEdges = snapshot?.edges ?? evaluation.discovery.edges;
  const graph = useMemo(() => buildGraph(mode, selected.state as Record<string, number>, selected.ageYears, discoveryEdges, Boolean(snapshot)), [mode, selected, discoveryEdges, snapshot]);
  const focus = nodeById(selectedNode);

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">Causal intelligence lab</p>
          <h1 className="mt-2 text-3xl md:text-4xl">The graph is a claim, not a decoration.</h1>
        </div>
        <div className="flex gap-1 text-sm" role="group" aria-label="Graph">
          {(["structural", "discovered", "overlay"] as Mode[]).map((item) => (
            <button key={item} type="button" className="choice capitalize" aria-pressed={mode === item} onClick={() => setMode(item)}>
              {item}
            </button>
          ))}
        </div>
      </header>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
        The structural graph is the assignment that generates the fleet. Discovery is a separate lagged partial-correlation search and a linear NOTEARS comparison. {evaluation.discovery.selectedMethod} was selected by cross-transformer stability, not by its ground-truth score. Undirected edges were left unoriented. Self-loops are listed rather than drawn.
      </p>
      {mode === "discovered" && (
        <div className="panel mt-4 p-4">
          <label htmlFor="discovery-window" className="kicker">Discovery window</label>
          <select id="discovery-window" className="ml-3 rounded bg-slate-900 p-2" value={windowIndex} onChange={(event) => setWindowIndex(Number(event.target.value))}>
            <option value={-1}>Full fleet study</option>
            {replay.map((week, index) => <option key={week.lastHour} value={index}>TX-07 · Week {index + 1}</option>)}
          </select>
          {snapshot && <p aria-live="polite" className="mt-2 text-sm text-muted">Hours {snapshot.lastHour - 167}–{snapshot.lastHour} · Cross-variable links: {snapshot.edges.filter(edge => edge.source !== edge.target).length}. Each weekly fit uses only those 168 hourly records. Changes reflect sampling variation as well as changing conditions.</p>}
        </div>
      )}
      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_300px]">
        <div className="panel h-[680px] overflow-hidden">
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            onNodeClick={(_, node) => setSelectedNode(node.id)}
            fitView
            colorMode="dark"
            proOptions={{ hideAttribution: true }}
            minZoom={0.4}
          >
            <Background color="#35506d" gap={22} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        <aside className="panel p-4">
          <p className="kicker">Selected node</p>
          <h2 className="mt-2 text-xl">{focus?.label ?? selectedNode}</h2>
          <p className="text-sm capitalize text-muted">{focus?.kind}</p>
          {!snapshot && <><p className="mono mt-4 text-2xl">{stateValue[selectedNode]?.(selected.state as Record<string, number>, selected.ageYears) ?? "—"}</p>
          <p className="mt-1 text-xs text-muted">Value at the last hour of {selected.name}.</p></>}
          <div className="mt-4 text-sm leading-6 text-muted">
            <p>Incoming structural parents: {parents(selectedNode).join(", ") || "none"}.</p>
            <p className="mt-2">Persistence: {STRUCTURAL_EDGES.some((edge) => edge.source === selectedNode && edge.target === selectedNode) ? "depends on its own previous hour" : "no self-lag in the structural model"}.</p>
          </div>
          {selectedNode === "voltage_fluctuation_pct" && (
            <p className="mt-4 rounded-2xl border border-violet/30 bg-violet/10 p-3 text-sm leading-6 text-violet">
              Voltage fluctuation is a correlation trap. Grid stress drives it and also drives load. It has no structural path into failure.
            </p>
          )}
        </aside>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="panel overflow-x-auto p-4">
          <p className="kicker">Association versus structural contrast</p>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="py-2">Contrast</th>
                <th>Unadjusted</th>
                <th>Adjusted</th>
                <th>Oracle</th>
                <th>Verdict</th>
              </tr>
            </thead>
            <tbody>
              {evaluation.effects.map((effect) => (
                <tr key={effect.id} className="border-t border-white/10">
                  <td className="py-3 pr-3">{effect.label}</td>
                  <td className="mono">{pct(effect.unadjustedRiskDifference)}</td>
                  <td className="mono">{pct(effect.adjusted.estimate)} <span className="text-xs text-muted">{effect.adjusted.ciLow == null ? "" : `(${pct(effect.adjusted.ciLow)} to ${pct(effect.adjusted.ciHigh)})`}</span></td>
                  <td className="mono">{pct(effect.oracle.estimate)}</td>
                  <td className="capitalize text-muted">{effect.verdict.replaceAll("-", " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel p-4 text-sm leading-6 text-muted">
          <p className="kicker">Discovery score</p>
          <p className="mt-3 text-white">Full fleet study · {evaluation.discovery.selectedMethod}. Skeleton F1 {evaluation.summary.discoveryF1.toFixed(2)}, precision {evaluation.summary.discoveryPrecision.toFixed(2)}, recall {evaluation.summary.discoveryRecall.toFixed(2)}, SHD {evaluation.summary.discoveryShd}.</p>
          <p className="mt-3">Absent by construction: {ABSENT_EDGES.map(([source, target]) => `${labelOf(source)} → ${labelOf(target)}`).join("; ")}.</p>
          <p className="mt-3">Age is read from the asset registry. It is not discovered from demeaned SCADA series.</p>
        </div>
      </div>
    </div>
  );
}

function labelOf(id: string) {
  return nodeById(id)?.label ?? id;
}

function parents(id: string) {
  return STRUCTURAL_EDGES.filter((edge) => edge.target === id && edge.source !== id).map((edge) => `${labelOf(edge.source)} (lag ${edge.lag})`);
}

function pct(value: number | null) {
  if (value == null || Number.isNaN(value)) return "—";
  return formatPercent(value);
}

function buildGraph(mode: Mode, state: Record<string, number>, age: number, discoveryEdges: typeof replay[number]["edges"], hideReadings: boolean) {
  const nodes: Node[] = GRAPH_NODES.map((node) => ({
    id: node.id,
    position: { x: node.x, y: node.y },
    data: { label: hideReadings ? node.label : `${node.label}\n${stateValue[node.id]?.(state, age) ?? ""}` },
    style: {
      width: 180,
      padding: 10,
      borderRadius: 14,
      background: "#101826",
      color: "#e8eef7",
      border: `1px solid ${node.kind === "trap" ? "#c3b6ff" : node.kind === "outcome" ? "#ff5d73" : "rgba(168,196,230,0.25)"}`,
      fontSize: 12,
      whiteSpace: "pre-line",
    },
  }));
  const structural = STRUCTURAL_EDGES.filter((edge) => edge.source !== edge.target);
  const discovered = discoveryEdges.filter((edge) => edge.source !== edge.target);
  const key = (source: string, target: string) => [source, target].sort().join("|");
  const structuralKeys = new Set(structural.map((edge) => key(edge.source, edge.target)));
  const discoveredKeys = new Set(discovered.map((edge) => key(edge.source, edge.target)));
  let edges: Edge[] = [];
  if (mode === "structural") edges = structural.map((edge, index) => styledEdge(`s-${index}`, edge.source, edge.target, `lag ${edge.lag}`, "#39d6ff"));
  if (mode === "discovered") {
    edges = discovered.map((edge, index) => styledEdge(`d-${index}`, edge.source, edge.target, edge.directed ? `lag ${edge.lag}` : "unoriented", edge.directed ? "#9aafc6" : "#ffc14d", !edge.directed));
  }
  if (mode === "overlay") {
    structural.forEach((edge, index) => {
      const matched = discoveredKeys.has(key(edge.source, edge.target));
      edges.push(styledEdge(`o-s-${index}`, edge.source, edge.target, matched ? "recovered" : "missed", matched ? "#3ddc97" : "#ff5d73", !matched));
    });
    discovered.forEach((edge, index) => {
      if (!structuralKeys.has(key(edge.source, edge.target))) {
        edges.push(styledEdge(`o-d-${index}`, edge.source, edge.target, "extra", "#c3b6ff", true));
      }
    });
  }
  return { nodes, edges };
}

function styledEdge(id: string, source: string, target: string, label: string, color: string, dashed = false): Edge {
  return {
    id,
    source,
    target,
    label,
    style: { stroke: color, strokeDasharray: dashed ? "5 4" : undefined },
    labelStyle: { fill: "#9aafc6", fontSize: 10 },
  };
}
