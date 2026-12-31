export const INK_FLOW_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/**
 * An analytical flow map built from area-preserving vortex rotations.
 * This is a pigment-advection approximation, not a Navier–Stokes simulation.
 * Inverse vortex maps deform pigment and cell membranes at absolute time, so
 * seeking neither replays a simulation nor depends on previous draw calls.
 */
export const INK_FLOW_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uSeed;
uniform float uSwirl;
uniform float uScale;
uniform float uStretch;
uniform float uFilaments;
uniform float uCells;
uniform float uRelief;
uniform float uFlow;
out vec4 outColor;

const float PI = 3.141592653589793;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash2(vec2 p) {
  return vec2(hash(p), hash(p + vec2(57.7, 19.3)));
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 w = f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(hash(i), hash(i + vec2(1,0)), w.x),
    mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), w.x), w.y);
}

vec2 rotate(vec2 p, float a) {
  return mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
}

vec2 vortex(vec2 p, vec2 center, float radius, float turn) {
  vec2 d = p-center;
  float a = turn*exp(-dot(d,d)/(radius*radius));
  return center + rotate(d,a);
}

vec4 flowMap(vec2 p) {
  float t = uTime * uFlow * 0.55;
  vec2 seed = vec2(uSeed*0.071, uSeed*0.113);
  vec2 membrane = p;
  // Large rolling eddies remain coherent while smaller eddies stretch their
  // boundaries. Each radial rotation preserves area, including its falloff.
  for (int layer=0; layer<2; layer++) {
    float k = float(layer);
    float radius = 0.82 - k*0.18;
    for (int i=0; i<4; i++) {
      float id = float(i) + k*5.0;
      vec2 h = hash2(vec2(id+2.0, k+9.0)+seed);
      vec2 c = (h-0.5)*vec2(3.5, 4.2);
      float signTurn = mod(float(i+layer),2.0)*2.0-1.0;
      float turn = signTurn * (1.4+uSwirl*4.4) * (0.69-k*0.12);
      turn *= 1.0 + 0.22*sin(t*0.63+id*1.9) + t*0.2;
      p = vortex(p,c,radius*(0.7+h.x*0.65),turn);
    }
    // Alternating shears stretch the eddies into sheets instead of circular
    // stamps. The map is deterministic at every requested time.
    p.x += sin(p.y*(1.9+k*0.6) + seed.x + t*0.28)
      * (0.15+uStretch*0.29);
    p.y += sin(p.x*(1.6+k*0.8) + seed.y - t*0.17)
      * (0.07+uStretch*0.14);
    if (layer==0) membrane = p;
  }
  return vec4(p,membrane);
}

vec2 smallVelocity(vec2 p) {
  float phase = uSeed*0.019+uTime*uFlow*0.09;
  vec2 k1 = vec2(5.8,3.9);
  vec2 k2 = vec2(-7.1,8.3);
  vec2 k3 = vec2(16.3,11.7);
  vec2 v = vec2(k1.y,-k1.x)*cos(dot(p,k1)+phase)*0.041;
  v += vec2(k2.y,-k2.x)*cos(dot(p,k2)-phase*0.7)*0.019;
  v += vec2(k3.y,-k3.x)*cos(dot(p,k3)+phase*1.3)*0.005;
  return v;
}

vec2 smallFlow(vec2 p) {
  float stepSize = 0.13+uFilaments*0.1;
  // A bounded midpoint integration of a divergence-free stream function adds
  // intermediate eddies, without a stateful solver or a procedural pan.
  for (int i=0;i<5;i++) {
    vec2 midpoint = p-smallVelocity(p)*stepSize*0.5;
    p -= smallVelocity(midpoint)*stepSize;
  }
  return p;
}

// Distances to irregular circular pigment voids. Multiple void scales create
// large openings, secondary pores and hairline capillaries between them.
vec2 bubbles(vec2 p) {
  vec2 cell = floor(p);
  vec2 local = fract(p);
  float nearest = 10.0;
  float second = 10.0;
  for (int y=-1; y<=1; y++) {
    for (int x=-1; x<=1; x++) {
      vec2 id = cell+vec2(x,y);
      vec2 h = hash2(id+uSeed*0.017);
      vec2 center = vec2(x,y)+0.18+h*0.64;
      float d = length(local-center) / (0.38+h.x*0.28);
      if (d<nearest) {
        second=nearest;
        nearest=d;
      } else {
        second=min(second,d);
      }
    }
  }
  return vec2(nearest,second-nearest);
}

vec4 pigments(vec2 p) {
  vec4 advection = flowMap(p);
  vec2 q = advection.xy;
  // Small eddies only modulate pigment detail; the coherent macro flow does
  // not inherit their coordinate distortion.
  vec2 detail = mix(q,smallFlow(q),0.3);
  vec2 s = vec2(uSeed*0.037,uSeed*0.029);
  float broad = noise(q*1.2+s);
  float middle = noise(detail*3.6+s+13.2);
  float grain = noise(detail*25.0+s);
  // Two irregular rivers seed the red branching sheet; cream and teal are
  // independent masses, so their internal flow is not a recolored red stripe.
  float riverA = q.x + 0.64*q.y + sin(q.y*1.5+s.x)*0.36;
  float riverB = q.x - q.y*0.7 + sin(q.y*2.0+s.y)*0.43 + 0.9;
  float river = min(abs(riverA),abs(riverB)*1.3);
  float redBody = 1.0-smoothstep(0.025,0.27+0.09*broad,river);
  float redHalo = 1.0-smoothstep(0.12,1.2,river);

  // The same macro flow carries the membrane, before the final fine eddies
  // stretch its apertures into unresolved threads. No independent grid moves
  // across the pigment, and there is no opaque bubble overlay.
  vec2 m = advection.zw;
  vec2 poreP = m * (3.3+uCells*2.5);
  poreP += vec2(noise(m*4.1+s),noise(m*4.3+s+29.3))*1.1;
  vec2 large = bubbles(poreP);
  vec2 small = bubbles(poreP*2.31+41.7);
  float aperture = mix(0.56,0.95,uCells);
  float aa = max(0.008,fwidth(large.x));
  float pore = smoothstep(aperture-aa,aperture+aa,large.x);
  float smallAA = max(0.009,fwidth(small.y));
  float finePatches = smoothstep(0.35,0.65,noise(m*2.3+s+26.0));
  float capillary = (1.0-smoothstep(0.01,0.026+smallAA,small.y))
    *min(1.0,0.06/smallAA)*finePatches;
  float cellRim = (1.0-smoothstep(0.004,0.014+aa*0.55,abs(large.x-aperture)))
    *min(1.0,0.035/aa);
  float webAA = max(0.008,fwidth(large.y));
  float webWidth = 0.018+pow(noise(m*3.2+s+18.7),2.0)*0.07;
  float web = (1.0-smoothstep(webWidth,webWidth+webAA,large.y))
    *min(1.0,(webWidth*2.0+0.02)/webAA);
  float trunk = 1.0-smoothstep(0.01,0.055,river);
  float red = redBody*mix(1.0,pore,uCells*0.92);
  red = max(red,trunk*(0.75+grain*0.25));
  float mRiverA = m.x+0.64*m.y+sin(m.y*1.5+s.x)*0.36;
  float mRiverB = m.x-m.y*0.7+sin(m.y*2.0+s.y)*0.43+0.9;
  float mHalo = 1.0-smoothstep(0.2,1.0,min(abs(mRiverA),abs(mRiverB)*1.3));
  float laceRegion = (0.17+0.83*max(mHalo,redHalo))*uCells;
  red = max(red,web*laceRegion*0.96);
  red = max(red,cellRim*laceRegion*smoothstep(0.38,0.6,middle)*0.78);
  red = max(red,capillary*laceRegion*0.58);

  float fine = noise(detail*10.7+s+14.2);
  float creamField = noise(q*1.48+s+6.7)*0.59
    + 0.15*sin(q.x*2.7-q.y*2.1+s.x) + middle*0.25+fine*0.13;
  float cream = smoothstep(0.43,0.62,creamField);
  vec2 fiberP = vec2(detail.x*7.7,detail.y*(16.0+uFilaments*39.0));
  fiberP.x += noise(detail*3.1+s)*3.0;
  float detailFilter = 1.0-smoothstep(0.45,1.8,length(fwidth(fiberP)));
  float fiber = (noise(fiberP+s)-0.5)*0.2*uFilaments*detailFilter;
  vec2 fineFiberP = vec2(detail.x*11.7,detail.y*(80.0+uFilaments*160.0));
  float fineFilter = 1.0-smoothstep(0.4,1.7,length(fwidth(fineFiberP)));
  float fineFiber = (noise(fineFiberP+s+9.7)-0.5)*uFilaments*fineFilter;
  float wisps = noise(vec2(detail.x*4.3,detail.y*15.7)+s+3.7)-0.5;
  float fleck = noise(detail*39.0+s+8.9)-0.5;
  vec3 teal = mix(vec3(0.025,0.19,0.20),vec3(0.16,0.41,0.37),broad);
  vec3 ivory = mix(vec3(0.83,0.69,0.48),vec3(1.0,0.97,0.87),
    0.49+middle*0.43+fine*0.08);
  vec3 vermilion = mix(vec3(0.58,0.065,0.017),vec3(1.0,0.24,0.045),
    0.42+broad*0.43+grain*0.08);
  vec3 base = mix(teal,ivory,cream);
  base += fiber * mix(vec3(0.65,0.78,0.64),vec3(0.5,0.4,0.28),cream);
  base += fineFiber*mix(vec3(0.13,0.17,0.13),vec3(0.075,0.05,0.025),cream);
  base += wisps*vec3(0.1,0.1,0.075)+fleck*0.021*detailFilter;
  base = mix(base,vermilion,clamp(red,0.0,1.0));
  float height = cream*0.12+redBody*0.055+broad*0.035;
  return vec4(base,height);
}

void main() {
  vec2 p = (gl_FragCoord.xy-uResolution*0.5)/min(uResolution.x,uResolution.y);
  p.y = -p.y;
  p = rotate(p,-0.16)*2.7/uScale;
  p *= vec2(1.0+uStretch*0.24,1.0-uStretch*0.16);
  vec4 paint = pigments(p);
  // Screen-space derivatives give a shallow wet-pigment relief without
  // pretending this single surface is a volumetric ink plume.
  vec3 normal = normalize(vec3(-dFdx(paint.a)*uResolution.x*0.025*uRelief,
    -dFdy(paint.a)*uResolution.y*0.025*uRelief,1.0));
  vec3 light = normalize(vec3(-0.4,0.6,1.0));
  float shade = 0.88+0.14*dot(normal,light);
  float sheen = pow(max(0.0,dot(normal,normalize(vec3(-0.3,0.45,1.8)))),18.0);
  vec3 color = paint.rgb*shade+vec3(1.0,0.94,0.83)*sheen*uRelief*0.025;
  float grain = hash(gl_FragCoord.xy+floor(uSeed))*0.009-0.0045;
  color += grain;
  outColor = vec4(clamp(color,0.0,1.0),1.0);
}
`;
