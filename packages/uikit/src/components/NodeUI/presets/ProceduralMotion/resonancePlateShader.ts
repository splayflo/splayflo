// World coordinates stay attached to the plate through viewport changes.
export const PLATE_VERTEX = `
varying vec2 vPlate;
uniform vec2 uSize;
void main() {
  gl_Position = vec4(position.xy, 0., 1.);
  vPlate = position.xy * vec2(uSize.x / uSize.y, 1.);
}
`;

export const PLATE_FRAGMENT = `
varying vec2 vPlate;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 p = vPlate;
  float light = exp(-dot((p - vec2(-.7,.58)) * vec2(.63,1.0), (p-vec2(-.7,.58)) * vec2(.63,1.0)));
  float stipple = hash(floor(p*870.));
  float fiber = hash(floor(vec2(p.x + p.y*.42, p.y - p.x*.42) * vec2(110.,1200.)));
  vec3 enamel = mix(vec3(.019,.060,.096), vec3(.063,.165,.216), .12 + .74*light);
  gl_FragColor = vec4(enamel + vec3(.012,.016,.017) * (stipple-.5) + .009 * (fiber-.5), 1.);
}
`;

export const GRAIN_VERTEX = `
uniform vec2 uSize;
uniform float uModeShift;
uniform float uAgitation;
uniform float uGrainLight;
uniform float uFocusSweep;
uniform float uTime;
attribute vec4 aBeds;
attribute vec4 aGrain;
attribute vec2 aSlope;
varying vec4 vGrain;
varying vec4 vLight;
void main() {
  // The front travels from the lower left to the upper right. Sorting order
  // comes from each seed's original position and stays fixed while scrubbing.
  vec2 home = position.xy;
  float location = .5 + .158*home.x + .191*home.y + .04*sin(home.y*3.6-home.x);
  float mode = smoothstep(location-.145,location+.145,mix(-.18,1.18,uModeShift));
  float released = 4.*mode*(1.-mode);
  float beat = sin(6.283*aGrain.y + uTime*(5.2+1.5*aGrain.x));
  vec2 direction = vec2(cos(aGrain.y*6.283),sin(aGrain.y*6.283));
  vec2 bed = mix(aBeds.xy,aBeds.zw,mode);
  float loose = min(.94, .79*released + uAgitation*(.10+.26*aGrain.w));
  vec2 p = mix(bed, home, loose);
  p += released * .022 * sin(3.14159*mode) * direction;
  p += direction * (.0013+.013*uAgitation+.003*released) * beat * (released + uAgitation);

  float aspect = uSize.x/uSize.y;
  float chip = smoothstep(.89,.99,aGrain.x);
  float height = (position.z+.010*chip)*(1.-.70*released) + (released+uAgitation)*(.001+.006*aGrain.z)*abs(beat);
  float diameter = mix(.008,.032,pow(aGrain.x,1.65)) + .022*chip;
  float grazing = dot(p,vec2(.40,.62));
  float swath = exp(-6.*pow(grazing - mix(-.85,.85,uFocusSweep), 2.));
  float grainAngle = 6.283*aGrain.y + (.85*mode+.36*beat*uAgitation)*aGrain.w;
  float relief = mix(aSlope.x,aSlope.y,mode) * (1.-.77*released);
  vGrain = vec4(cos(grainAngle),sin(grainAngle),aGrain.z,aGrain.w);
  vLight = vec4(relief,swath,uGrainLight,aGrain.x);

  #ifdef GRAIN_SHADOW
    p += vec2(.62,-.81) * (height*.67+diameter*.29);
    gl_PointSize = max(1.5, (diameter*1.55+height*.21)*uSize.y*.5);
  #else
    p.y += height*.31;
    gl_PointSize = max(1.5, diameter*uSize.y*.5);
  #endif
  gl_Position = vec4(p/vec2(aspect,1.), -.12-7.5*height-.001*aGrain.w, 1.);
}
`;

export const GRAIN_SHADOW_FRAGMENT = `
void main() {
  vec2 v=gl_PointCoord*2.-1.;
  float alpha = 1.-smoothstep(.14,1.,dot(v,v));
  gl_FragColor = vec4(.012,.016,.021,.34*alpha);
}
`;

export const GRAIN_FRAGMENT = `
varying vec4 vGrain;
varying vec4 vLight;
void main() {
  vec2 cart = vec2(gl_PointCoord.x-.5,.5-gl_PointCoord.y)*2.;
  vec2 local = mat2(vGrain.x,-vGrain.y,vGrain.y,vGrain.x)*cart;
  local.y /= .61+.36*vGrain.w;
  local.x += local.y * (.22*vGrain.z-.11);

  // Four to six irregular cleavage faces around an off-center polished table.
  float sides = floor(4.+2.99*vGrain.w);
  float arc = 6.283185/sides;
  float theta = atan(local.y,local.x);
  float face = floor(theta/arc+.5);
  float axis = face*arc;
  vec2 edge = vec2(cos(axis),sin(axis));
  float radial = dot(local,edge);
  float outer = .79+.075*cos(axis*2.+vGrain.z*5.);
  float aa = clamp(fwidth(radial)*.62,.035,.26);
  float coverage = 1.-smoothstep(outer-aa,outer+aa,radial);
  if (coverage < .035) discard;

  vec2 facetXY = mat2(vGrain.x,vGrain.y,-vGrain.y,vGrain.x)*edge;
  vec3 facet = normalize(vec3(facetXY * (.73+.42*vGrain.w), .78));
  vec3 crown = normalize(vec3(.47*sin(vGrain.z*25.),.52*cos(vGrain.w*17.),1.));
  float chip = smoothstep(.64,.98,vLight.w);
  float table = .32+.16*chip;
  float upper = 1.-smoothstep(table-aa*.45,table+aa*.45,radial+dot(local,vec2(.17,-.11)));
  vec3 normal = normalize(mix(facet,crown,upper));
  float lambert = max(dot(normal,vec3(-.61,.64,.47)),0.);
  vec3 reflected = reflect(vec3(.03,.18,-.983),normal);
  float window = smoothstep(.61,.94,dot(reflected,normalize(vec3(-.65,.56,.54))));
  float rim = smoothstep(.69,.95,dot(reflected,normalize(vec3(.75,.10,.58))));
  float edgeCatch = (1.-smoothstep(.028,.14,abs(radial-table))) * lambert;
  vec3 copper = mix(vec3(.37,.125,.062),vec3(.77,.369,.155),vGrain.z);
  float bedLight = clamp(.91+.37*vLight.x+.12*vLight.y,.49,1.34);
  float smallFleck = .82+.18*vLight.w;
  vec3 metal = copper*(.36+1.03*lambert)*bedLight*smallFleck;
  // Broad brushed faces reflect the dim warm room between two light panels.
  float satin = chip * (.28+.72*upper) * (.45+.55*lambert);
  metal += vec3(.30,.154,.082)*satin;
  metal += vec3(1.0,.79,.54)*window*(.56+.48*vLight.y+.75*vLight.z);
  metal += vec3(.39,.48,.54)*rim*.33 + vec3(.12,.07,.04)*edgeCatch;
  gl_FragColor=vec4(metal,coverage);
}
`;
