import type { Noise } from "@/lib/causal/step";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normal(rand: () => number) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function drawNoise(rand: () => number): Noise {
  return {
    grid: normal(rand),
    ambient: normal(rand),
    load: normal(rand),
    voltage: normal(rand),
    moisture: normal(rand),
    winding: normal(rand),
    oil: normal(rand),
    maint_u: rand(),
    failure_u: rand(),
  };
}

export function hashSeed(id: string, salt: number) {
  let hash = salt >>> 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export function noiseBank(seed: number, draws: number, horizon: number) {
  const bank: Noise[][] = [];
  for (let draw = 0; draw < draws; draw += 1) {
    const rand = mulberry32((seed + draw * 1013) >>> 0);
    const path: Noise[] = [];
    for (let hour = 0; hour < horizon; hour += 1) path.push(drawNoise(rand));
    bank.push(path);
  }
  return bank;
}
