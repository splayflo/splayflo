import type { CameraPath } from "@splayflo/models";

/** Prompt-ready directions, preserving signed turns and every timed pose. */
export function cameraPathDirections(path: CameraPath): string {
  const first = path.keyframes[0];
  if (first === undefined) {
    return "";
  }
  // Keep small edits meaningful while hiding arithmetic noise in clip times.
  const number = new Intl.NumberFormat("en-US", {
    maximumSignificantDigits: 15,
    useGrouping: false,
  });
  const lines = [
    "## Camera directions",
    "",
    `One continuous ${number.format(path.duration)}-second shot. Keep the camera aimed at the subject throughout.`,
    "",
    "Horizontal angle 0° is the front view; positive angles move right around the subject in the camera preview. Elevation 0° is at subject level, with positive angles above it. Distance 1× is the reference-view distance, not a physical measurement.",
    "",
    `Start at horizontal angle ${number.format(first.azimuth)}°, elevation ${number.format(first.elevation)}°, and distance ${number.format(first.distance)}×.`,
    "",
  ];
  if (first.time > 0) {
    lines.push(
      `- 0–${number.format(first.time * path.duration)}s: Hold the starting camera position.`
    );
  }
  let previous = first;
  for (const next of path.keyframes.slice(1)) {
    const azimuth = next.azimuth - previous.azimuth;
    const elevation = next.elevation - previous.elevation;
    const distance = next.distance - previous.distance;
    const movements = [
      azimuth === 0
        ? ""
        : `Orbit ${number.format(Math.abs(azimuth))}° to the ${azimuth > 0 ? "right" : "left"} (${number.format(previous.azimuth)}° → ${number.format(next.azimuth)}°)`,
      elevation === 0
        ? ""
        : `${elevation > 0 ? "Rise" : "Lower"} around the subject (${number.format(previous.elevation)}° → ${number.format(next.elevation)}° elevation)`,
      distance === 0
        ? ""
        : `Move ${distance < 0 ? "closer to" : "farther from"} the subject (${number.format(previous.distance)}× → ${number.format(next.distance)}× distance)`,
    ].filter(Boolean);
    const unchanged = [
      azimuth === 0 ? "horizontal angle" : "",
      elevation === 0 ? "elevation" : "",
      distance === 0 ? "distance" : "",
    ].filter(Boolean);
    const instructions =
      movements.length === 0
        ? "Hold the camera position."
        : `${movements.join("; ")}.${movements.length > 1 ? " Perform these movements together." : ""}${unchanged.length > 0 ? ` Keep ${unchanged.join(" and ")} constant.` : ""}`;
    lines.push(
      `- ${number.format(previous.time * path.duration)}–${number.format(next.time * path.duration)}s: ${instructions}`
    );
    previous = next;
  }
  if (previous.time < 1) {
    lines.push(
      `- ${number.format(previous.time * path.duration)}–${number.format(path.duration)}s: Hold the final camera position.`
    );
  }
  return lines.join("\n");
}
