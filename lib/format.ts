export function formatPercent(value: number, digits = 1) {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatPoints(delta: number, digits = 1) {
  const points = delta * 100;
  const abs = Math.abs(points).toFixed(digits);
  if (points > 0.05) return `+${abs} pp`;
  if (points < -0.05) return `−${abs} pp`;
  return `0.0 pp`;
}

export function formatNumber(value: number, digits = 1) {
  return value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function formatCredits(value: number) {
  const amount = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(value));
  return `${amount} cr`;
}

export function formatUsd(value: number) {
  return formatCredits(value);
}

export function formatTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const clock = new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Kolkata",
  }).format(date);
  return `${clock} IST`;
}

export function statusFor(risk: number): "stable" | "watch" | "critical" {
  if (risk >= 0.18) return "critical";
  if (risk >= 0.08) return "watch";
  return "stable";
}
