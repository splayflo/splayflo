/** Trims a fixed-point number's trailing zeros: "1.0" reads "1". */
const trimmed = (value: number, digits: number) =>
  String(Number(value.toFixed(digits)));

/**
 * A length in meters as the spec words it (spec, "Words on screen"): a tenth
 * of a meter under 10 m ("1.2 m", "0 m"), whole meters under a kilometer
 * ("85 m"), then kilometers, a tenth under 10 km ("1.2 km") and whole past
 * it. Negative values carry a minus sign (U+2212); one that rounds to zero
 * reads "0 m".
 */
export function formatMeters(meters: number): string {
  const size = Math.abs(meters);
  let text: string;
  if (Number(size.toFixed(1)) < 10) {
    text = `${trimmed(size, 1)} m`;
  } else if (Math.round(size) < 1000) {
    text = `${Math.round(size)} m`;
  } else if (Number((size / 1000).toFixed(1)) < 10) {
    text = `${trimmed(size / 1000, 1)} km`;
  } else {
    text = `${Math.round(size / 1000)} km`;
  }
  return meters < 0 && text !== "0 m" ? `−${text}` : text;
}
