import spec from "@/ai/scm_spec.json";

export const scmSpec = spec;
export const equations = spec.equations;

export type TwinState = {
  grid_stress: number;
  ambient_temp_c: number;
  load_pct: number;
  voltage_fluctuation_pct: number;
  cooling_efficiency: number;
  oil_moisture_ppm: number;
  winding_temp_c: number;
  oil_temp_c: number;
  insulation_health: number;
  overload_event: number;
  maintenance_event: number;
  failure_probability: number;
  failure_event: number;
  cooling_degradation: number;
};

export type Noise = {
  grid: number;
  ambient: number;
  load: number;
  voltage: number;
  moisture: number;
  winding: number;
  oil: number;
  maint_u: number;
  failure_u: number;
};

export type UnitStatic = {
  age: number;
  loadBias: number;
};

export type Intervention = {
  loadScale?: number;
  loadSetpoint?: number;
  coolingDelta?: number;
  maintenanceForced?: boolean | null;
  voltageSetpoint?: number;
};

function clip(value: number, low: number, high: number) {
  return value < low ? low : value > high ? high : value;
}

function sigmoid(value: number) {
  if (value >= 0) {
    const ez = Math.exp(-value);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(value);
  return ez / (1 + ez);
}

export function step(
  prev: TwinState,
  noise: Noise,
  hourIndex: number,
  intervention: Intervention | null | undefined,
  unit: UnitStatic,
): TwinState {
  const p = equations;
  const iv = intervention ?? {};
  const age = unit.age;
  const diurnal = Math.sin((2 * Math.PI * (hourIndex % 24)) / 24 - 0.6);
  const season = Math.sin((2 * Math.PI * (hourIndex % (24 * 90))) / (24 * 90));

  const grid = clip(p.grid_ar * prev.grid_stress + p.grid_shock * noise.grid, -6, 6);
  const ambient = clip(
    p.ambient_base +
      p.ambient_diurnal * diurnal +
      p.ambient_season * season +
      p.ambient_ar * (prev.ambient_temp_c - p.ambient_base) +
      p.ambient_shock * noise.ambient,
    -8,
    48,
  );

  const maintLogit =
    p.maint_intercept +
    p.maint_insulation * (80 - prev.insulation_health) +
    p.maint_moisture * (prev.oil_moisture_ppm - 12) +
    p.maint_age * (age - 10);
  const forced = iv.maintenanceForced ?? null;
  const maintenance = forced === null ? (noise.maint_u < sigmoid(maintLogit) ? 1 : 0) : forced ? 1 : 0;

  let load =
    p.load_base +
    unit.loadBias +
    p.load_diurnal * diurnal +
    p.load_grid * grid +
    p.load_age * age +
    p.load_shock * noise.load;
  load = clip(load, 15, 120);
  if (iv.loadSetpoint != null) load = clip(iv.loadSetpoint, 15, 120);
  else if (iv.loadScale != null) load = clip(load * iv.loadScale, 15, 120);

  let voltage = p.voltage_base + p.voltage_load * (load - 60) + p.voltage_grid * grid + p.voltage_shock * noise.voltage;
  if (iv.voltageSetpoint != null) voltage = iv.voltageSetpoint;
  voltage = clip(voltage, -2, 12);

  const overload = load >= p.overload_threshold ? 1 : 0;
  let cooling = prev.cooling_efficiency * p.cooling_persist - p.cooling_overload_damage * prev.overload_event;
  if (maintenance === 1) cooling += p.cooling_maint;
  cooling += iv.coolingDelta ?? 0;
  cooling = clip(cooling, 0.4, 1);

  let moisture =
    prev.oil_moisture_ppm +
    p.moisture_cooling * (1.15 - cooling) +
    p.moisture_ambient * Math.max(ambient - 24, 0) +
    p.moisture_age * age -
    (maintenance === 1 ? p.moisture_maint : 0) +
    p.moisture_shock * noise.moisture;
  moisture = clip(moisture, 3, 50);

  const thermalTarget =
    p.winding_offset + p.winding_load * load * (1.22 - p.winding_cooling * cooling) + p.winding_ambient * (ambient - 20);
  const winding = clip(
    p.winding_ar * prev.winding_temp_c + (1 - p.winding_ar) * thermalTarget + p.winding_shock * noise.winding,
    5,
    160,
  );

  const oilTarget = 0.72 * winding + 0.15 * ambient + 10 * (1 - cooling);
  const oil = clip(p.oil_ar * prev.oil_temp_c + (1 - p.oil_ar) * oilTarget + p.oil_shock * noise.oil, 5, 140);

  let insulation =
    prev.insulation_health -
    (p.insul_winding * Math.max(winding - p.insul_winding_threshold, 0) +
      p.insul_moisture * Math.max(moisture - p.insul_moisture_threshold, 0) +
      p.insul_overload * overload +
      p.insul_oil * Math.max(oil - p.insul_oil_threshold, 0) +
      p.insul_age * age);
  if (maintenance === 1) insulation += p.insul_maint;
  insulation = clip(insulation, 1, 100);

  const logit =
    p.risk_intercept +
    p.risk_insulation * ((100 - insulation) / 10) +
    p.risk_winding * Math.max(winding - p.risk_winding_threshold, 0) +
    p.risk_moisture * Math.max(moisture - p.risk_moisture_threshold, 0) +
    p.risk_age * Math.max(age - p.risk_age_threshold, 0) +
    p.risk_oil * Math.max(oil - p.risk_oil_threshold, 0) +
    p.risk_overload * overload;
  const risk = sigmoid(logit);
  const failure = noise.failure_u < risk ? 1 : 0;
  const coolingDegradation = prev.cooling_efficiency - cooling > 0.008 && maintenance === 0 ? 1 : 0;

  return {
    grid_stress: grid,
    ambient_temp_c: ambient,
    load_pct: load,
    voltage_fluctuation_pct: voltage,
    cooling_efficiency: cooling,
    oil_moisture_ppm: moisture,
    winding_temp_c: winding,
    oil_temp_c: oil,
    insulation_health: insulation,
    overload_event: overload,
    maintenance_event: maintenance,
    failure_probability: risk,
    failure_event: failure,
    cooling_degradation: coolingDegradation,
  };
}

export function horizonFailureProbability(risks: number[]) {
  let survive = 1;
  for (const risk of risks) survive *= 1 - risk;
  return 1 - survive;
}
