import model from "@/artifacts/model.json";
import type { TwinState } from "@/lib/causal/step";

type DeployedModel = {
  features: string[];
  mean: number[];
  std: number[];
  coef: number[];
  intercept: number;
  threshold: number;
};

const deployed = model as DeployedModel;

export function featureVector(state: TwinState, ageYears: number) {
  const values: Record<string, number> = {
    load_pct: state.load_pct,
    ambient_temp_c: state.ambient_temp_c,
    winding_temp_c: state.winding_temp_c,
    oil_temp_c: state.oil_temp_c,
    cooling_efficiency: state.cooling_efficiency,
    oil_moisture_ppm: state.oil_moisture_ppm,
    insulation_health: state.insulation_health,
    voltage_fluctuation_pct: state.voltage_fluctuation_pct,
    equipment_age_years: ageYears,
    grid_stress: state.grid_stress,
    maintenance_event: state.maintenance_event,
    overload_event: state.overload_event,
    cooling_degradation: state.cooling_degradation,
  };
  return deployed.features.map((feature) => values[feature]);
}

export function sigmoid(value: number) {
  if (value >= 0) return 1 / (1 + Math.exp(-value));
  const ez = Math.exp(value);
  return ez / (1 + ez);
}

export function scoreFailure(state: TwinState, ageYears: number) {
  const vector = featureVector(state, ageYears);
  let logit = deployed.intercept;
  for (let index = 0; index < vector.length; index += 1) {
    const scale = deployed.std[index] || 1;
    logit += deployed.coef[index] * ((vector[index] - deployed.mean[index]) / scale);
  }
  return sigmoid(logit);
}

export function modelThreshold() {
  return deployed.threshold;
}

export function modelFeatures() {
  return deployed.features;
}
