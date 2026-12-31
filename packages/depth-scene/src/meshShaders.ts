import { DEPTH_QUALITY } from "./constants";

export const PREPARED_VERTEX = `
attribute vec3 aPosition;
attribute vec2 aUv;
uniform vec2 uCamera;
uniform float uCrop;
varying vec2 vUv;
void main(){
 float nearPlane=0.5;
 float farPlane=80.0;
 float a=(farPlane+nearPlane)/(farPlane-nearPlane);
 float b=2.0*farPlane*nearPlane/(farPlane-nearPlane);
 gl_Position=vec4((aPosition.xy-uCamera)/uCrop,a*aPosition.z-b,aPosition.z);
 vUv=aUv;
}`;
export const PREPARED_FRAGMENT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uImage;
void main(){
 vec4 color=texture2D(uImage,vUv);
 if(color.a<0.03)discard;
 gl_FragColor=color;
}`;

// Pixel-level inverse projection follows the generic depth renderer's surface
// crossing algorithm. Fragment depth uses the same camera frame as source object planes.
export const BACKGROUND_VERTEX = `
attribute vec2 aPosition;
varying vec2 vUv;
void main(){
 vUv=vec2(aPosition.x*0.5+0.5,0.5-aPosition.y*0.5);
 gl_Position=vec4(aPosition,0.0,1.0);
}`;
export const BACKGROUND_FRAGMENT = `
#extension GL_EXT_frag_depth : require
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uImage;
uniform sampler2D uSource;
uniform sampler2D uDepth;
uniform sampler2D uBackground;
uniform vec2 uOffset;
uniform vec2 uTexel;
uniform float uCrop;
uniform float uSamples;
void writeDepth(float relativeDepth,vec2 uv){
 // A reconstructed sample under retained source coverage is hidden content.
 // It must not occlude a second copy of the same visible surface.
 if(texture2D(uDepth,uv).a>0.0){gl_FragDepthEXT=1.0;return;}
 float inverseDepth=max(0.02,1.0-relativeDepth);
 float nearPlane=0.5;
 float farPlane=80.0;
 float a=(farPlane+nearPlane)/(farPlane-nearPlane);
 float b=2.0*farPlane*nearPlane/(farPlane-nearPlane);
 gl_FragDepthEXT=(a-b*inverseDepth)*0.5+0.5;
}
void main(){
 vec2 base=(vUv-0.5)*uCrop+0.5;
 if(dot(uOffset,uOffset)<0.000000001){
  gl_FragColor=texture2D(uSource,base);
  writeDepth(texture2D(uDepth,base).r,base);
  return;
 }
 float previous=1.0;
 float previousDelta=-1.0;
 for(int i=0;i<=${DEPTH_QUALITY.maximumSamples};i++){
  if(float(i)>uSamples)break;
  float layer=1.0-float(i)/uSamples;
  float proximity=1.0-texture2D(uDepth,base-uOffset*layer).r;
  float delta=proximity-layer;
  if(delta>=0.0&&previousDelta<0.0){
   float nearLayer=previous;
   float farLayer=layer;
   for(int refine=0;refine<6;refine++){
    float middle=(nearLayer+farLayer)*0.5;
    float atMiddle=1.0-texture2D(uDepth,base-uOffset*middle).r;
    if(atMiddle>=middle)farLayer=middle;
    else nearLayer=middle;
   }
   float hit=(nearLayer+farLayer)*0.5;
   vec2 uv=base-uOffset*hit;
   float surface=1.0-texture2D(uDepth,uv).r;
   if(abs(surface-hit)<${DEPTH_QUALITY.surfaceTolerance}){
    gl_FragColor=texture2D(uImage,clamp(uv,uTexel*0.5,1.0-uTexel*0.5));
    writeDepth(1.0-surface,uv);
    return;
   }
  }
  previous=layer;
  previousDelta=delta;
 }
 vec2 backgroundUv=base;
 for(int i=0;i<4;i++){
  float depth=texture2D(uBackground,backgroundUv).a;
  backgroundUv=base-uOffset*(1.0-depth);
 }
 vec4 farSurface=texture2D(uBackground,clamp(backgroundUv,uTexel*0.5,1.0-uTexel*0.5));
 gl_FragColor=vec4(farSurface.rgb,1.0);
 writeDepth(farSurface.a,backgroundUv);
}`;
