const MILLION = 1_000_000;
const THOUSAND = 1000;

export function formatContextLength(value: number): string {
  if (value <= 0) {
    return "—";
  }
  if (value >= MILLION) {
    return `${Math.round(value / MILLION)}M ctx`;
  }
  if (value >= THOUSAND) {
    return `${Math.round(value / THOUSAND)}K ctx`;
  }
  return `${value} ctx`;
}
