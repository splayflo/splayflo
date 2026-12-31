/**
 * Warp a rectangular sheet of printed paper into the interior of a tube.
 * Its cylinder seam joins at u=0/1. Material coordinates never move on the sheet.
 */
export const PAPER_THROAT_VERTEX_SHADER = `
uniform float uWinding;
uniform float uPinch;
varying vec2 vPaper;
varying vec3 vSurface;
varying vec3 vNormal;
varying float vCrease;

const float TAU = 6.28318530718;

vec2 axisAt(float depth) {
  return vec2(
    0.54 * sin(0.39 * depth - 0.6) + 0.27 * sin(0.17 * depth + 0.5),
    0.33 * sin(0.47 * depth + 0.3) - 0.15 * cos(0.19 * depth)
  );
}

float gatheredLip(float depth, float angle, float station, float side) {
  float facing = cos(angle - side);
  float along = (depth - station - 0.78 * sin(angle - side)) / 0.92;
  return exp(-along * along - 1.65 * (1.0 - facing));
}

vec3 wall(float depth, float a, out float crease) {
  float curl = gatheredLip(depth, a, 3.8, 1.15)
             + 0.90 * gatheredLip(depth, a, 10.0, -1.25)
             + 0.85 * gatheredLip(depth, a, 17.2, 2.5);
  // The near end still has a folded-over hem. Seen broadside its stripes climb
  // over the foreground fold before the continuous sheet rolls into the throat.
  float hemDepth = (depth + 0.67 - 0.60 * sin(a * 2.0 - 0.3)) / 0.63;
  float hem = exp(-hemDepth * hemDepth - 1.5 * (1.0 - cos(a - 3.65)));
  float waist = 1.0 - (0.29 + 0.41 * uPinch) * curl - (0.26 + 0.30 * uPinch) * hem;
  float flare = 1.0 + 0.12 * sin(0.94 * depth - 0.7);
  float radius = 1.86 * waist * flare;
  float scallop = 1.0 + 0.115 * cos(3.0 * a - 0.17 * depth)
                        + 0.055 * sin(2.0 * a + 0.68 * depth);
  vec2 section = radius * scallop * vec2(1.14 * cos(a), 0.87 * sin(a));
  // A true rolled-back edge: the lip doubles over in depth and hides the wall behind it.
  float rolledDepth = depth - (0.85 + 1.12 * uPinch) * curl - (1.18 + 0.85 * uPinch) * hem;
  float turn = -0.45 - depth * (0.19 + 0.64 * uWinding)
               - 0.55 * sin(0.52 * depth - 0.5) - 0.12 * cos(0.92 * depth);
  float unrolled = 1.0 - smoothstep(0.8, 3.8, depth);
  turn += unrolled * (0.39 * sin(1.76 * depth + 0.2) + 0.16 * sin(2.8 * depth - 0.7));
  vec2 across = vec2(cos(turn) * section.x - sin(turn) * section.y,
                     sin(turn) * section.x + cos(turn) * section.y);
  crease = curl + hem;
  return vec3(axisAt(depth) + across, -rolledDepth);
}

void main() {
  // Spend most triangles where the lens can resolve the hem. The distant tube
  // has the same longitudinal extent with a much smaller screen-space footprint.
  float depth = -5.0 + min(uv.y, 0.50) * 19.0
                     + clamp(uv.y - 0.50, 0.0, 0.30) * 31.666667
                     + max(uv.y - 0.80, 0.0) * 145.0;
  float a = TAU * uv.x;
  float unused;
  vSurface = wall(depth, a, vCrease);
  vec3 around = wall(depth, a + 0.001, unused) - vSurface;
  vec3 along = wall(depth + 0.001, a, unused) - vSurface;
  vNormal = normalize(cross(around, along));
  vPaper = vec2(uv.x, depth);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vSurface, 1.0);
}
`;

export const PAPER_THROAT_FRAGMENT_SHADER = `
uniform float uRibbon;
varying vec2 vPaper;
varying vec3 vSurface;
varying vec3 vNormal;
varying float vCrease;

// Exact screen-pixel coverage of the periodic block of black ink on the sheet.
float blackIntegral(float x) {
  return floor(x) * 0.49 + min(fract(x), 0.49);
}

void main() {
  float a = vPaper.x * 6.2831853;
  float band = vPaper.x * 29.0 + 0.45 * sin(a * 2.0 + vPaper.y * 0.54)
                                + 0.30 * sin(a - vPaper.y * 0.33);
  float footprint = max(0.001, abs(dFdx(band)) + abs(dFdy(band)));
  float lo = band - 0.5 * footprint;
  float hi = band + 0.5 * footprint;
  float black = clamp((blackIntegral(hi) - blackIntegral(lo)) / footprint, 0.0, 1.0);

  // One vermilion ribbon is printed in the paper gap between adjacent black strokes.
  float center = 17.75;
  float halfWidth = mix(0.16, 0.43, uRibbon);
  float red = clamp((min(hi, center + halfWidth) - max(lo, center - halfWidth)) / footprint, 0.0, 1.0);

  vec3 normal = normalize(vNormal);
  vec3 toEye = normalize(cameraPosition - vSurface);
  if (dot(normal, toEye) < 0.0) normal = -normal;
  float diffuse = 0.5 + 0.5 * dot(normal, normalize(vec3(-0.45, 0.76, 0.47)));
  float facing = clamp(dot(toEye, normal), 0.0, 1.0);
  float distanceIntoTube = max(0.0, cameraPosition.z - vSurface.z);
  float depthShadow = 0.12 * smoothstep(1.0, 12.0, distanceIntoTube);
  float shadow = 0.12 * (1.0 - facing) + 0.14 * vCrease + depthShadow;
  float shade = 0.88 + 0.13 * diffuse - shadow;
  vec3 paper = vec3(1.0, 0.966, 0.891) * shade;
  vec3 soot = vec3(0.028, 0.030, 0.029) + 0.019 * diffuse;
  vec3 vermilion = vec3(0.995, 0.218, 0.085) * (0.85 + 0.15 * shade);
  vec3 color = mix(mix(paper, soot, black), vermilion, red);
  // Optical falloff at the distant mouth keeps subpixel bands from blinking.
  color = mix(color, vec3(0.80, 0.75, 0.64), smoothstep(17.0, 43.0, distanceIntoTube));
  gl_FragColor = vec4(color, 1.0);
}
`;
