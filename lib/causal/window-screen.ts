import spec from "@/ai/scm_spec.json";

/**
 * Single-asset lagged partial correlation.
 *
 * This is the browser screen for one transformer window. It uses the same
 * variables, lags, partial-correlation threshold, Fisher threshold, conditioning
 * depth, and sink rule as the offline lagged PC search. It does not run
 * NOTEARS, and it does not repeat the cross-transformer stability selection.
 * A surviving link is not an intervention effect and is not an input to the optimizer.
 */

const discovery = spec.discovery;

export const WINDOW_SCREEN = {
  name: "Single-asset lagged partial correlation",
  variables: [
    "grid_stress",
    "ambient_temp_c",
    "load_pct",
    "voltage_fluctuation_pct",
    "cooling_efficiency",
    "oil_moisture_ppm",
    "winding_temp_c",
    "oil_temp_c",
    "insulation_health",
    "overload_event",
    "maintenance_event",
    "failure_probability",
  ],
  lags: discovery.lags,
  minAbsPartialR: discovery.minAbsPartialR,
  alpha: discovery.alpha,
  maxConditioning: discovery.maxConditioning,
  maxSubsetsPerSize: 12,
  sinks: discovery.sinks,
  minimumAlignedHours: 30,
  limitations: [
    "One transformer and one window. The offline study instead compares lagged PC with NOTEARS and selects by stability across the fleet.",
    "Constant inputs and windows with fewer than 30 aligned hours produce no links.",
    "A partial correlation is not a modelled intervention effect. This screen does not choose the optimizer plan.",
  ],
} as const;

export type ScreenEdge = {
  source: string;
  target: string;
  lag: number;
  directed: boolean;
  partialR: number;
  p: number;
  n: number;
};

export type ScreenResult = {
  name: typeof WINDOW_SCREEN.name;
  status: "ok" | "insufficient";
  n: number;
  constantVariables: string[];
  edges: ScreenEdge[];
};

export function screenWindow(rows: Array<Record<string, number | string>>): ScreenResult {
  const variables = WINDOW_SCREEN.variables;
  const lags = [...WINDOW_SCREEN.lags];
  const lagMax = Math.max(...lags);
  const empty: ScreenResult = {
    name: WINDOW_SCREEN.name,
    status: "insufficient",
    n: 0,
    constantVariables: [],
    edges: [],
  };
  if (rows.length <= lagMax) return empty;

  const demeaned: Record<string, number[]> = {};
  const constantVariables: string[] = [];
  for (const variable of variables) {
    const values = rows.map((row) => Number(row[variable]));
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const centered = values.map((value) => value - mean);
    demeaned[variable] = centered;
    if (populationStd(values) < 1e-8) constantVariables.push(variable);
  }

  const aligned: Record<string, number[]> = {};
  const count = rows.length - lagMax;
  for (const variable of variables) {
    for (const lag of lags) {
      const column: number[] = [];
      for (let index = lagMax; index < rows.length; index += 1) {
        column.push(demeaned[variable][index - lag]);
      }
      aligned[`${variable}__L${lag}`] = column;
    }
  }
  if (count < WINDOW_SCREEN.minimumAlignedHours) {
    return { ...empty, n: count, constantVariables };
  }

  const minR = WINDOW_SCREEN.minAbsPartialR;
  const alpha = WINDOW_SCREEN.alpha;
  const sinks = new Set<string>([...WINDOW_SCREEN.sinks]);
  const edges: ScreenEdge[] = [];
  const seenUndirected = new Set<string>();

  for (const target of variables) {
    const y = aligned[`${target}__L0`];
    const candidates: Array<{ source: string; lag: number; correlation: number }> = [];
    for (const source of variables) {
      for (const lag of lags) {
        if (lag === 0 && source === target) continue;
        if (lag === 0 && source > target) continue;
        const correlation = safeCorr(y, aligned[`${source}__L${lag}`]);
        if (Math.abs(correlation) >= minR) candidates.push({ source, lag, correlation });
      }
    }
    candidates.sort((left, right) => Math.abs(right.correlation) - Math.abs(left.correlation));

    for (const candidate of candidates) {
      const x = aligned[`${candidate.source}__L${candidate.lag}`];
      const others = candidates.filter((item) => item !== candidate);
      let bestR = safeCorr(y, x);
      let bestP = fisherP(bestR, y.length, 0);
      let separated = Math.abs(bestR) < minR || bestP >= alpha;
      const maxSize = Math.min(WINDOW_SCREEN.maxConditioning, others.length);
      for (let size = 1; size <= maxSize && !separated; size += 1) {
        const pool = others.slice(0, Math.max(size + 2, size));
        const subsets = combinations(pool, size).slice(0, WINDOW_SCREEN.maxSubsetsPerSize);
        for (const subset of subsets) {
          const z = subset.map((item) => aligned[`${item.source}__L${item.lag}`]);
          const [correlation, pValue] = partial(y, x, z);
          if (Math.abs(correlation) < Math.abs(bestR)) {
            bestR = correlation;
            bestP = pValue;
          }
          if (Math.abs(correlation) < minR || pValue >= alpha) {
            separated = true;
            bestR = correlation;
            bestP = pValue;
            break;
          }
        }
      }
      if (separated) continue;
      const lag = candidate.lag;
      const source = candidate.source;
      if (lag === 0 && !sinks.has(target) && !sinks.has(source)) {
        const [left, right] = [source, target].sort();
        const key = `${left}|${right}`;
        if (seenUndirected.has(key)) continue;
        seenUndirected.add(key);
        edges.push({ source: left, target: right, lag: 0, directed: false, partialR: bestR, p: bestP, n: count });
      } else {
        let src: string = source;
        let dst: string = target;
        if (sinks.has(source) && !sinks.has(target) && lag === 0) {
          src = target;
          dst = source;
        }
        edges.push({ source: src, target: dst, lag, directed: true, partialR: bestR, p: bestP, n: count });
      }
    }
  }

  return { name: WINDOW_SCREEN.name, status: "ok", n: count, constantVariables, edges };
}

export function edgeKey(edge: Pick<ScreenEdge, "source" | "target" | "lag" | "directed">) {
  return `${edge.source}|${edge.target}|${edge.lag}|${edge.directed ? 1 : 0}`;
}

export function diffEdges(previous: ScreenEdge[], next: ScreenEdge[]) {
  const before = new Map(previous.map((edge) => [edgeKey(edge), edge]));
  const after = new Map(next.map((edge) => [edgeKey(edge), edge]));
  const appeared = next.filter((edge) => !before.has(edgeKey(edge)));
  const disappeared = previous.filter((edge) => !after.has(edgeKey(edge)));
  const persisted = next.filter((edge) => before.has(edgeKey(edge)));
  return { appeared, disappeared, persisted };
}

function populationStd(values: number[]) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function safeCorr(left: number[], right: number[]) {
  if (populationStd(left) < 1e-8 || populationStd(right) < 1e-8) return 0;
  const value = pearson(left, right);
  return Number.isFinite(value) ? value : 0;
}

function pearson(left: number[], right: number[]) {
  const n = left.length;
  let meanLeft = 0;
  let meanRight = 0;
  for (let index = 0; index < n; index += 1) {
    meanLeft += left[index];
    meanRight += right[index];
  }
  meanLeft /= n;
  meanRight /= n;
  let num = 0;
  let leftSq = 0;
  let rightSq = 0;
  for (let index = 0; index < n; index += 1) {
    const a = left[index] - meanLeft;
    const b = right[index] - meanRight;
    num += a * b;
    leftSq += a * a;
    rightSq += b * b;
  }
  if (leftSq < 1e-16 || rightSq < 1e-16) return 0;
  return num / Math.sqrt(leftSq * rightSq);
}

function fisherP(correlation: number, n: number, conditioning: number) {
  const clipped = Math.max(Math.min(correlation, 0.999999), -0.999999);
  const z = 0.5 * Math.log((1 + clipped) / (1 - clipped));
  const se = 1 / Math.sqrt(Math.max(n - conditioning - 3, 1));
  return erfc(Math.abs(z / se) / Math.SQRT2);
}

function partial(y: number[], x: number[], columns: number[][]): [number, number] {
  const z = columns.length ? transpose(columns) : null;
  const residualY = residual(y, z);
  const residualX = residual(x, z);
  if (populationStd(residualY) < 1e-8 || populationStd(residualX) < 1e-8) return [0, 1];
  const correlation = pearson(residualY, residualX);
  return [correlation, fisherP(correlation, y.length, columns.length)];
}

function transpose(columns: number[][]) {
  const n = columns[0].length;
  const rows: number[][] = Array.from({ length: n }, () => new Array(columns.length));
  for (let column = 0; column < columns.length; column += 1) {
    for (let row = 0; row < n; row += 1) rows[row][column] = columns[column][row];
  }
  return rows;
}

function residual(y: number[], z: number[][] | null) {
  if (!z || z.length === 0) {
    const mean = y.reduce((sum, value) => sum + value, 0) / y.length;
    return y.map((value) => value - mean);
  }
  const n = y.length;
  const k = z[0].length + 1;
  const design = z.map((row) => [1, ...row]);
  const coef = leastSquares(design, y);
  if (!coef) {
    const mean = y.reduce((sum, value) => sum + value, 0) / y.length;
    return y.map((value) => value - mean);
  }
  return y.map((value, index) => {
    let predicted = 0;
    for (let column = 0; column < k; column += 1) predicted += design[index][column] * coef[column];
    return value - predicted;
  });
}

function leastSquares(design: number[][], y: number[]) {
  const n = y.length;
  const k = design[0].length;
  const matrix = design.map((row) => [...row]);
  const target = [...y];
  for (let col = 0; col < k; col += 1) {
    let norm = 0;
    for (let row = col; row < n; row += 1) norm += matrix[row][col] ** 2;
    norm = Math.sqrt(norm);
    if (norm < 1e-12) continue;
    const pivot = matrix[col][col] + (matrix[col][col] >= 0 ? norm : -norm);
    const reflector = new Array(n - col);
    reflector[0] = pivot;
    for (let row = col + 1; row < n; row += 1) reflector[row - col] = matrix[row][col];
    let reflectorNorm = 0;
    for (const value of reflector) reflectorNorm += value ** 2;
    if (reflectorNorm < 1e-18) continue;
    for (let j = col; j < k; j += 1) {
      let dot = 0;
      for (let row = col; row < n; row += 1) dot += reflector[row - col] * matrix[row][j];
      const scale = (2 * dot) / reflectorNorm;
      for (let row = col; row < n; row += 1) matrix[row][j] -= scale * reflector[row - col];
    }
    let dot = 0;
    for (let row = col; row < n; row += 1) dot += reflector[row - col] * target[row];
    const scale = (2 * dot) / reflectorNorm;
    for (let row = col; row < n; row += 1) target[row] -= scale * reflector[row - col];
  }
  const coef = new Array(k).fill(0);
  for (let index = k - 1; index >= 0; index -= 1) {
    if (Math.abs(matrix[index][index]) < 1e-10) return null;
    let sum = target[index];
    for (let column = index + 1; column < k; column += 1) sum -= matrix[index][column] * coef[column];
    coef[index] = sum / matrix[index][index];
  }
  return coef;
}

function erfc(value: number) {
  const sign = value < 0 ? -1 : 1;
  const absolute = Math.abs(value);
  const t = 1 / (1 + 0.3275911 * absolute);
  const polynomial = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  const erf = sign * (1 - polynomial * Math.exp(-absolute * absolute));
  return 1 - erf;
}

function combinations<T>(items: T[], size: number) {
  const out: T[][] = [];
  const picked: T[] = [];
  const walk = (start: number) => {
    if (picked.length === size) {
      out.push([...picked]);
      return;
    }
    for (let index = start; index < items.length; index += 1) {
      picked.push(items[index]);
      walk(index + 1);
      picked.pop();
    }
  };
  walk(0);
  return out;
}
