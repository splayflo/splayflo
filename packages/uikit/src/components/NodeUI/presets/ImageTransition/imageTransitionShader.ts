export const IMAGE_TRANSITION_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;out vec2 vUv;
void main(){vUv=vec2(aPosition.x*.5+.5,.5-aPosition.y*.5);gl_Position=vec4(aPosition,0.,1.);}`;

export const IMAGE_TRANSITION_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uA;uniform sampler2D uB;
uniform vec3 uCameraA;uniform vec3 uCameraB;
uniform vec2 uFitA;uniform vec2 uFitB;
uniform float uMotionA;uniform float uMotionB;
uniform float uDirectionA;uniform float uDirectionB;
uniform float uBlend;uniform float uTime;uniform float uLoopDuration;
uniform int uStyle;
uniform float uProgress;uniform float uAngle;uniform float uDistortion;
uniform float uSpin;uniform float uSoftness;uniform float uAspect;
uniform int uConnection;
uniform float uSpinB;uniform float uShear;uniform float uGlitch;uniform float uChromatic;
uniform vec3 uImageA;uniform vec3 uImageB;
uniform vec2 uExit;uniform vec2 uEntry;
in vec2 vUv;out vec4 outColor;
float lightAt(sampler2D image,vec2 p){return dot(textureLod(image,clamp(p,vec2(0.),vec2(1.)),6.).rgb,vec3(.2126,.7152,.0722));}
vec2 sourcePoint(vec2 uv,vec3 camera,vec2 fit){
 vec2 halfView=min(vec2(.5),fit/(2.*camera.z));
 return (uv-.5)*fit/camera.z+clamp(camera.xy,halfView,vec2(1.)-halfView);
}
vec2 screenPoint(vec2 point,vec3 camera,vec2 fit){
 vec2 halfView=min(vec2(.5),fit/(2.*camera.z));
 return (point-clamp(camera.xy,halfView,vec2(1.)-halfView))*camera.z/fit+.5;
}
vec2 rotateAt(vec2 uv,vec2 pivot,float turn){
 vec2 d=(uv-pivot)*vec2(uAspect,1.);
 float c=cos(turn),s=sin(turn);
 return pivot+mat2(c,s,-s,c)*d/vec2(uAspect,1.);
}
float signalHash(float value){return fract(sin(value*127.1+311.7)*43758.5453);}
float imageNoise(vec2 p){
 vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 float a=signalHash(cell.x+cell.y*57.3),b=signalHash(cell.x+1.+cell.y*57.3);
 float c=signalHash(cell.x+(cell.y+1.)*57.3),d=signalHash(cell.x+1.+(cell.y+1.)*57.3);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)*2.-1.;
}
vec2 safeSource(vec2 p,bool imageWarp){
 // Reflected source pixels keep a deformed edge from smearing one texel across the screen.
 if(uStyle==3 || imageWarp || (uConnection==1 && uProgress>0. && uProgress<1. && (uDistortion>0. || abs(uShear)>0. || abs(uSpin)>0. || abs(uSpinB)>0. || uGlitch>0.))){p=1.-abs(mod(p,2.)-1.);}
 return clamp(p,vec2(.00001),vec2(.99999));
}
vec3 surface(sampler2D image,vec2 uv,vec3 camera,vec2 fit,float motion,float direction,vec3 imageTransform){
 bool imageWarp=abs(imageTransform.y)+abs(imageTransform.z)>0.;
 vec2 p=sourcePoint(uv,camera,fit);
 vec2 e=vec2(.025,.018);
 vec2 gradient=vec2(lightAt(image,p+vec2(e.x,0.))-lightAt(image,p-vec2(e.x,0.)),lightAt(image,p+vec2(0.,e.y))-lightAt(image,p-vec2(0.,e.y)));
 float phase=uLoopDuration>0.?6.28318530718*mod(uTime,uLoopDuration)/uLoopDuration:0.;
 vec2 flowPhase=uLoopDuration>0.?vec2(phase):vec2(uTime*.35,uTime*.28);
 vec2 drift=vec2(gradient.y,-gradient.x)*.65+vec2(sin(p.y*5.1+flowPhase.x),cos(p.x*4.6-flowPhase.y))*.3;
 float angle=radians(direction);drift=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*drift;
 p+=motion*drift;
 // These are image-local states. Their amplitude interpolates with the image's
 // camera, while global time keeps noise phase continuous across its joins.
 p.x+=imageTransform.y*.08*sin((p.y-.5)*6.2831853)*fit.x/camera.z;
 if(abs(imageTransform.z)>0.){
  // A closed orbit matches both phase and velocity at the loop seam.
  vec2 offset=uLoopDuration>0.?vec2(sin(phase),cos(phase)-1.)*.6:vec2(uTime*.18,-uTime*.13);
  vec2 n=p*8.+offset;
  p+=vec2(imageNoise(n),imageNoise(n+vec2(19.7,43.1)))*imageTransform.z*.025*fit/camera.z;
 }
 if(uConnection==1 && uGlitch>0.){
  float row=floor(vUv.y*72.),beat=floor(uTime*28.);
  float signalGate=step(.8,signalHash(row+beat*31.7));
  float tear=(signalHash(row*3.1+beat*13.4)-.5)*uGlitch*.075*signalGate;
  // Thin gated strips shift at most 3.75% of the output width, at any camera zoom.
  p+=vec2(tear,tear*.04)*fit/camera.z;
 }
 vec3 color=texture(image,safeSource(p,imageWarp)).rgb;
 if(uConnection==1 && uChromatic>0.){
  float split=uChromatic*.015;
  // Color separation is capped at 1.5% of the output width, independent of depth.
  vec2 separation=vec2(split,split*.1)*fit/camera.z;
  color.r=texture(image,safeSource(p+separation,imageWarp)).r;
  color.b=texture(image,safeSource(p-separation,imageWarp)).b;
 }
 return color;
}
void main(){
 float p=uProgress, envelope=sin(3.14159265*p);
 vec2 axis=vec2(cos(radians(uAngle)),sin(radians(uAngle)));
 float span=abs(axis.x)+abs(axis.y);
 vec2 uvA=rotateAt(vUv,vec2(.5),radians(uSpin+uImageA.x));
 vec2 uvB=rotateAt(vUv,vec2(.5),radians(uSpinB+uImageB.x));
 float amount=uBlend;
 if(uStyle==1){
  uvA-=axis*p*span;
  uvB+=axis*(1.-p)*span;
 }
 if(uStyle==3 || (uStyle==0 && uDistortion>0.)){
  vec2 pivotA=screenPoint(uExit,uCameraA,uFitA),pivotB=screenPoint(uEntry,uCameraB,uFitB);
  float warp=uDistortion*envelope;
  if(uConnection==1){
   float edge=sin(3.14159265*vUv.x)*sin(3.14159265*vUv.y);
   warp*=edge*envelope*envelope*envelope;
  }
  uvA=rotateAt(uvA,pivotA,warp*1.8*exp(-length(uvA-pivotA)*1.4));
  uvB=rotateAt(uvB,pivotB,-warp*1.8*exp(-length(uvB-pivotB)*1.4));
  uvA+=axis*warp*.16;
  uvB-=axis*warp*.16;
 }
 if(uConnection==1 && abs(uShear)>0.){
  vec2 tangent=vec2(-axis.y,axis.x);
  float foldA=sin(dot(uvA-.5,tangent)*4.2);
  float foldB=sin(dot(uvB-.5,tangent)*4.2);
  uvA+=axis*foldA*uShear*.22;
  uvB-=axis*foldB*uShear*.22;
 }
 vec3 a=surface(uA,uvA,uCameraA,uFitA,uMotionA,uDirectionA,uImageA);
 vec3 b=surface(uB,uvB,uCameraB,uFitB,uMotionB,uDirectionB,uImageB);
 if(uStyle==1 || uStyle==2 || uStyle==3){
  float field=dot(vUv-.5,axis)/span+.5;
  if(uStyle==2){
   field+=sin(dot(vUv-.5,vec2(-axis.y,axis.x))*12.)*uDistortion*.25;
  }
  if(uStyle==3){
   float ink=lightAt(uA,sourcePoint(uvA,uCameraA,uFitA));
   field=mix(field,ink,uDistortion*.8);
  }
  float width=max(.002,uSoftness*.5);
  amount=smoothstep(field-width,field+width,mix(-width,1.+width,p));
 }
 if(uStyle==4){amount=smoothstep(.5-uSoftness*.5,.5+uSoftness*.5,p);}
 // Exact endpoints meet their shared shot poses without a residual mask.
 if(p<=0.){amount=0.;}
 if(p>=1.){amount=1.;}
 outColor=vec4(mix(a,b,amount),1.);
}`;
