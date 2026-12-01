(defparameter *scene-vertex-source*
  "attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uViewProjection;
uniform mat4 uModel;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vNormal = (uModel * vec4(aNormal, 0.0)).xyz;
  vColor = aColor;
  gl_Position = uViewProjection * uModel * vec4(aPosition, 1.0);
}")

(defparameter *scene-fragment-source*
  "precision mediump float;
varying vec3 vNormal;
varying vec3 vColor;
uniform vec3 uLightDirection;
uniform float uAmbient;
uniform float uDiffuse;
void main() {
  vec3 normal = normalize(vNormal);
  float light = max(dot(normal, normalize(uLightDirection)), 0.0);
  gl_FragColor = vec4(vColor * (uAmbient + uDiffuse * light), 1.0);
}")

(defparameter *post-vertex-source*
  "attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}")

(defparameter *tone-fragment-source*
  "precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform vec2 uDirection;
uniform float uPitch;
uniform float uBlurRadius;
uniform float uBlack;
uniform float uWhite;
uniform float uLevels;

float luminance(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

vec4 sampleTone(vec2 uv) {
  vec4 color = texture2D(uScene, uv);
  if (uLevels < 0.5) {
    return color;
  }
  float span = max(uWhite - uBlack, 0.0001);
  float tone = clamp((luminance(color.rgb) - uBlack) / span, 0.0, 1.0);
  float ink = tone * color.a;
  return vec4(ink, ink, ink, color.a);
}

void main() {
  float sigma = max(uBlurRadius * uPitch, 0.0);
  vec2 offsetStep = uDirection * (sigma / 4.0) / uResolution;
  vec4 sum = sampleTone(vUv) * 0.227027;
  sum += (sampleTone(vUv + offsetStep) + sampleTone(vUv - offsetStep)) * 0.1945946;
  sum += (sampleTone(vUv + offsetStep * 2.0) + sampleTone(vUv - offsetStep * 2.0)) * 0.1216216;
  sum += (sampleTone(vUv + offsetStep * 3.0) + sampleTone(vUv - offsetStep * 3.0)) * 0.054054;
  sum += (sampleTone(vUv + offsetStep * 4.0) + sampleTone(vUv - offsetStep * 4.0)) * 0.016216;
  gl_FragColor = sum;
}")

(defparameter *cell-fragment-source*
  "precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform vec2 uInputResolution;
uniform float uPitch;
uniform float uGridAngle;

void main() {
  float angle = radians(uGridAngle);
  float c = cos(angle);
  float s = sin(angle);
  vec2 halfGrid = uResolution * 0.5;
  vec2 index = floor(vUv * uResolution);
  vec2 q = index - halfGrid + 0.5;
  vec2 point = uInputResolution * 0.5 + uPitch * vec2(c * q.x - s * q.y,
                                                      s * q.x + c * q.y);
  vec4 color = texture2D(uScene, point / uInputResolution);
  float coverage = color.a;
  float tone = coverage > 0.0001 ? color.r / coverage : 0.0;
  gl_FragColor = vec4(tone, 0.0, 0.0, coverage);
}")

(defparameter *halftone-fragment-source*
  "precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform vec2 uInputResolution;
uniform float uPitch;
uniform float uGridAngle;
uniform vec3 uPaper;
uniform vec3 uInk;

float radiusCurve(float darkness) {
  float d = clamp(darkness, 0.0, 1.0);
  float coefficient = d < 0.70
    ? 0.5
    : mix(0.5, 0.7071, smoothstep(0.70, 1.0, d));
  return coefficient * sqrt(d);
}

void main() {
  vec2 screen = uResolution;
  vec2 grid = uInputResolution;
  vec2 halfGrid = grid * 0.5;
  float angle = radians(uGridAngle);
  float c = cos(angle);
  float s = sin(angle);

  vec2 pixel = floor(vUv * screen) + 0.5;
  vec2 offset = pixel - screen * 0.5;
  vec2 q = vec2(c * offset.x + s * offset.y,
                -s * offset.x + c * offset.y) / uPitch;
  vec2 cell = floor(q);
  vec2 index = cell + halfGrid;
  vec3 color = uPaper;

  if (index.x >= 0.0 && index.y >= 0.0 && index.x < grid.x && index.y < grid.y) {
    vec4 cellColor = texture2D(uScene, (index + 0.5) / grid);
    float coverage = step(0.5, cellColor.a);
    float darkness = clamp(1.0 - cellColor.r, 0.0, 1.0);
    float radius = floor(radiusCurve(darkness) * uPitch + 0.5);
    vec2 centerQ = cell + 0.5;
    vec2 center = screen * 0.5 + uPitch * vec2(c * centerQ.x - s * centerQ.y,
                                               s * centerQ.x + c * centerQ.y);
    vec2 centerPixel = floor(center) + 0.5;
    float dotMask = step(length(pixel - centerPixel), radius);
    color = mix(uPaper, uInk, dotMask * coverage);
  }

  gl_FragColor = vec4(color, 1.0);
}")

(defparameter *frost-fragment-source*
  "precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform float uSubject;
uniform float uAperture;
uniform float uSoftness;
uniform float uFeather;
uniform float uBlurGrow;
uniform float uBlur;
uniform float uSheetDensity;
uniform float uProgress;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float ignition(vec2 p) {
  return fract(52.9829189 * fract(0.06711056 * p.x + 0.00583715 * p.y));
}



void main() {
  vec2 pixel = floor(vUv * uResolution);
  float radial = length(pixel - uResolution * 0.5);
  float closing = smoothstep(0.55, 1.0, uProgress);
  float base = uSubject * uAperture;
  float radius = base * (1.0 - closing * 1.8);
  float feather = mix(max(radius * uSoftness, 8.0), base * uFeather, closing);
  float outside = smoothstep(radius - feather, radius + feather, radial);

  vec4 sharp = texture2D(uScene, vUv);
  float average = texture2D(uScene, vUv, uBlur * (1.0 + closing * uBlurGrow) * outside).r;
  float density = (uPaper.r - average) / max(uPaper.r - uInk.r, 0.0001);
  density = clamp(density * mix(1.0, uSheetDensity, outside), 0.0, 1.0);

  bool softInk = density > ignition(pixel);
  bool sharpInk = sharp.r < 0.5;
  bool ink = outside > hash(pixel + 5.3) ? softInk : sharpInk;
  gl_FragColor = vec4(ink ? uInk : uPaper, 1.0);
}")

(defparameter *grain-fragment-source*
  "precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform float uRagged;
uniform float uDust;
uniform float uDropout;
uniform vec3 uPaper;
uniform vec3 uInk;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 pixel = floor(vUv * uResolution);
  vec2 jitter = (vec2(hash(pixel), hash(pixel + vec2(71.3, 13.7))) - 0.5) * uRagged;
  vec4 sampled = texture2D(uScene, (pixel + 0.5 + jitter) / uResolution);
  float noise = hash(pixel + 19.1);
  bool ink = sampled.r < 0.5;
  if (!ink && noise < uDust) {
    ink = true;
  }
  if (ink && noise < uDropout) {
    ink = false;
  }
  gl_FragColor = vec4(ink ? uInk : uPaper, 1.0);
}")
