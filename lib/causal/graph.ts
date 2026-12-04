import spec from "@/ai/scm_spec.json";

export type GraphNode = {
  id: string;
  label: string;
  kind: "exogenous" | "confounder" | "driver" | "mediator" | "trap" | "action" | "outcome";
  x: number;
  y: number;
};

export const GRAPH_NODES: GraphNode[] = [
  { id: "equipment_age_years", label: "Equipment age", kind: "exogenous", x: 0, y: 20 },
  { id: "ambient_temp_c", label: "Ambient temperature", kind: "exogenous", x: 0, y: 180 },
  { id: "grid_stress", label: "Grid stress", kind: "confounder", x: 0, y: 340 },
  { id: "load_pct", label: "Load", kind: "driver", x: 250, y: 40 },
  { id: "maintenance_event", label: "Maintenance", kind: "action", x: 250, y: 200 },
  { id: "voltage_fluctuation_pct", label: "Voltage fluctuation", kind: "trap", x: 250, y: 360 },
  { id: "overload_event", label: "Overload", kind: "mediator", x: 500, y: 0 },
  { id: "cooling_efficiency", label: "Cooling efficiency", kind: "driver", x: 500, y: 140 },
  { id: "winding_temp_c", label: "Winding temperature", kind: "mediator", x: 500, y: 280 },
  { id: "oil_moisture_ppm", label: "Oil moisture", kind: "mediator", x: 500, y: 420 },
  { id: "oil_temp_c", label: "Oil temperature", kind: "mediator", x: 750, y: 160 },
  { id: "insulation_health", label: "Insulation health", kind: "mediator", x: 750, y: 340 },
  { id: "failure_probability", label: "Failure probability", kind: "outcome", x: 1000, y: 240 },
];

export type StructuralEdge = { source: string; target: string; lag: number };

export const STRUCTURAL_EDGES: StructuralEdge[] = spec.structuralEdges.map((edge) => ({
  source: String(edge[0]),
  target: String(edge[1]),
  lag: Number(edge[2]),
}));

export const ABSENT_EDGES = spec.absentEdges;

export function nodeById(id: string) {
  return GRAPH_NODES.find((node) => node.id === id);
}
