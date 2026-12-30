const fs = require("fs");
const path = require("path");
const vm = require("vm");

const context = vm.createContext({});
for (const name of ["bundle.js", "boot-bundle.js"]) {
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, name), "utf8"),
    context,
  );
}

const {
  makeSettings,
  makeCoverSettings,
  COVERVERTEXSOURCE,
  COVERFRAGMENTSOURCE,
  coverPitch,
  coverCanvasSize,
  coverEnterProgress,
  coverExitProgress,
  coverDrawKey,
  coverUniformValues,
  coverRank,
  coverStepped,
  coverCutoff,
  coverEdge,
  coverEdgeStep,
  coverRadius,
  fract,
  popHash,
  popNoise,
  radiusCurve,
} = context;

let failures = 0;

function check(name, condition) {
  if (condition) {
    console.log("ok   " + name);
  } else {
    console.error("FAIL " + name);
    failures += 1;
  }
}

function close(a, b, tolerance = 1e-9) {
  return Math.abs(a - b) <= tolerance;
}

const settings = makeCoverSettings();
const post = makeSettings().post;
const scene = fs.readFileSync(path.join(__dirname, "..", "public", "scene.js"), "utf8");
const boot = fs.readFileSync(path.join(__dirname, "..", "public", "boot.js"), "utf8");

check(
  "cover settings keep the original scroll and uniform values",
  settings.pin === 0.6 &&
    settings.exit === 0.45 &&
    settings.band === 0.26 &&
    settings.shrinkSteps === 5 &&
    settings.jitter === 0.07 &&
    settings.blob === 0.12 &&
    settings.maxDpr === 2,
);
check(
  "cover settings reuse the matching post values",
  settings.cellCount === post.cellCount &&
    settings.gridAngle === post.gridAngle &&
    settings.popSteps === post.popSteps &&
    settings.popGroup === post.popGroup &&
    settings.popNoiseScale === post.popNoiseScale,
);
check(
  "cover vertex shader matches the fullscreen triangle",
  COVERVERTEXSOURCE ===
    "attribute vec2 aPosition; void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }",
);
const sharedParts = [
  "float popHash(vec2 p)",
  "float popNoise(vec2 p)",
  "float radiusCurve(float darkness)",
];
check(
  "cover fragment shader shares the pop and radius fragments",
  sharedParts.every((part) => COVERFRAGMENTSOURCE.includes(part)) &&
    COVERFRAGMENTSOURCE.includes(
      "mix(0.5, 0.71, smoothstep(0.70, 1.0, d))",
    ),
);
check(
  "scene shader keeps its own radius end coefficient",
  sharedParts.every((part) => scene.includes(part)) &&
    scene.includes("mix(0.5, 0.7071, smoothstep(0.70, 1.0, d))") &&
    !scene.includes("mix(0.5, 0.71, smoothstep(0.70, 1.0, d))"),
);
check(
  "cover fragment shader exposes the expected uniforms",
  [
    "uniform vec2 uResolution;",
    "uniform float uPitch;",
    "uniform float uProgress;",
    "uniform float uPopSteps;",
    "uniform float uPopGroup;",
    "uniform float uPopJitter;",
    "uniform float uPopBlob;",
    "uniform float uPopNoiseScale;",
    "uniform float uBand;",
    "uniform float uShrinkSteps;",
    "uniform float uExit;",
  ].every((part) => COVERFRAGMENTSOURCE.includes(part)) &&
    COVERFRAGMENTSOURCE.includes("float angle = radians(45.0);"),
);

check(
  "cover pitch follows the cell count",
  coverPitch(1440, settings.cellCount) === 11 &&
    coverPitch(1280, settings.cellCount) === 10 &&
    coverPitch(1200, settings.cellCount) === 9 &&
    coverPitch(10, settings.cellCount) === 1 &&
    coverPitch(10, 0) === 10,
);
check(
  "cover canvas size clamps the pixel ratio and stays positive",
  JSON.stringify(coverCanvasSize(390, 844, 3, settings.maxDpr)) ===
    JSON.stringify({ width: 780, height: 1688, dpr: 2 }) &&
    JSON.stringify(coverCanvasSize(320, 200, 0, settings.maxDpr)) ===
      JSON.stringify({ width: 320, height: 200, dpr: 1 }) &&
    JSON.stringify(coverCanvasSize(0, 0, 1, settings.maxDpr)) ===
      JSON.stringify({ width: 1, height: 1, dpr: 1 }),
);
check(
  "cover progress follows enter and exit scroll ranges",
  coverEnterProgress(600, 600) === 0 &&
    coverEnterProgress(600, 300) === 0.5 &&
    coverEnterProgress(600, 0) === 1 &&
    coverEnterProgress(600, -100) === 1 &&
    coverExitProgress(360, 360) === 0 &&
    coverExitProgress(360, 180) === 0.5 &&
    coverExitProgress(360, 0) === 1,
);
check(
  "cover draw key includes size, progress and exit flag",
  coverDrawKey(780, 1688, 0.125, false) === "780x1688:0.12500:0" &&
    coverDrawKey(780, 1688, 0.5, true) === "780x1688:0.50000:1",
);

const enterUniforms = coverUniformValues(settings, 0.4, false, 11, 1200, 800);
const exitUniforms = coverUniformValues(settings, 0.6, true, 7, 780, 1688);
check(
  "cover enter uniforms match settings",
  enterUniforms.resolution[0] === 1200 &&
    enterUniforms.resolution[1] === 800 &&
    enterUniforms.pitch === 11 &&
    enterUniforms.progress === 0.4 &&
    enterUniforms.exit === 0 &&
    enterUniforms.steps === 20 &&
    enterUniforms.group === 2 &&
    enterUniforms.jitter === 0.07 &&
    enterUniforms.blob === 0.12 &&
    enterUniforms.noiseScale === 0.06 &&
    enterUniforms.band === 0.26 &&
    enterUniforms.shrinkSteps === 5,
);
check(
  "cover exit uniforms flip the exit flag",
  exitUniforms.exit === 1 &&
    exitUniforms.pitch === 7 &&
    exitUniforms.resolution[0] === 780 &&
    exitUniforms.resolution[1] === 1688,
);

const shaderUniforms = [
  ...COVERFRAGMENTSOURCE.matchAll(/^uniform\s+(vec2|float)\s+(\w+);$/gm),
].map(([, type, name]) => ({ type, name }));
const locationsBlock =
  (boot.match(/locations\s*=\s*\{([\s\S]*?)\};/) || [])[1] || "";
const locationEntries = [
  ...locationsBlock.matchAll(
    /(\w+)\s*:\s*gl\.getUniformLocation\(program,\s*'([^']+)'\)/g,
  ),
].map(([, key, name]) => ({ key, name }));
const locationByName = new Map(locationEntries.map((entry) => [entry.name, entry]));
const uniformNames = shaderUniforms.map((uniform) => uniform.name).sort();
check(
  "cover boot looks up every shader uniform location once",
  shaderUniforms.length === 11 &&
    locationEntries.length === shaderUniforms.length &&
    new Set(locationEntries.map((entry) => entry.key)).size ===
      locationEntries.length &&
    JSON.stringify(locationEntries.map((entry) => entry.name).sort()) ===
      JSON.stringify(uniformNames),
);
const floatSetters = [
  ...boot.matchAll(
    /gl\.uniform1f\(locations\.(\w+),\s*values\.(\w+)\)/g,
  ),
].map(([, locationKey, valueKey]) => ({ locationKey, valueKey }));
const vec2Setters = [
  ...boot.matchAll(
    /gl\.uniform2f\(locations\.(\w+),\s*values\.(\w+)\[0\],\s*values\.\2\[1\]\)/g,
  ),
].map(([, locationKey, valueKey]) => ({ locationKey, valueKey }));
const setterKeys = [...floatSetters, ...vec2Setters].map(
  (setter) => setter.locationKey,
);
check(
  "cover boot sets all shader uniforms through locations",
  setterKeys.length === shaderUniforms.length &&
    new Set(setterKeys).size === shaderUniforms.length &&
    shaderUniforms.every(({ name }) => {
      const entry = locationByName.get(name);
      return entry !== undefined && setterKeys.includes(entry.key);
    }),
);
const vec2Uniforms = shaderUniforms.filter((uniform) => uniform.type === "vec2");
const floatUniforms = shaderUniforms.filter(
  (uniform) => uniform.type === "float",
);
check(
  "cover boot sets vec2 uniforms with uniform2f and scalars with uniform1f",
  vec2Setters.length === vec2Uniforms.length &&
    floatSetters.length === floatUniforms.length &&
    vec2Setters.every(({ locationKey, valueKey }) => {
      const entry = locationByName.get(vec2Uniforms[0].name);
      return (
        entry !== undefined &&
        entry.key === locationKey &&
        valueKey === locationKey
      );
    }) &&
    floatSetters.every(
      ({ locationKey, valueKey }) =>
        locationKey === valueKey &&
        floatUniforms.some(
          (uniform) => locationByName.get(uniform.name).key === locationKey,
        ),
    ),
);
check(
  "cover uniform values expose every shader uniform field",
  JSON.stringify(Object.keys(enterUniforms).sort()) ===
    JSON.stringify(locationEntries.map((entry) => entry.key).sort()),
);

check("fract handles negatives", fract(-0.25) === 0.75 && fract(1.25) === 0.25);
const rawHash = fract(Math.sin(3.2 * 127.1 + 7.1 * 311.7) * 43758.5453);
check(
  "pop hash matches the shader hash range",
  close(popHash(0, 0), 0, 1e-12) &&
    close(popHash(3.2, 7.1), rawHash, 1e-12) &&
    popHash(3.2, 7.1) >= 0 &&
    popHash(3.2, 7.1) < 1,
);
check(
  "pop noise stays bounded and hits its corners",
  close(popNoise(0, 0), 0, 1e-12) &&
    popNoise(1.3, 2.7) >= 0 &&
    popNoise(1.3, 2.7) <= 1,
);
check(
  "radius curve follows the cover end coefficient",
  close(radiusCurve(0), 0) &&
    close(radiusCurve(0.49), 0.5 * Math.sqrt(0.49)) &&
    close(radiusCurve(0.7), 0.5 * Math.sqrt(0.7)) &&
    close(radiusCurve(1), 0.71) &&
    radiusCurve(-1) === 0 &&
    close(radiusCurve(2), 0.71),
);
const order = 0.25;
const blob = popNoise(1.3, 2.7);
const hash = popHash(5.5, 8.1);
const rank = coverRank(order, blob, hash, settings.blob, settings.jitter);
const medianBlob = coverRank(0.25, 0.5, 0.5, settings.blob, settings.jitter);
check(
  "cover rank clamps and keeps neutral noise at the order",
  rank >= 0 && rank <= 1 &&
    close(medianBlob, 0.25) &&
    coverRank(0, 0, 0, 1, 1) >= 0 &&
    coverRank(1, 1, 1, 1, 1) <= 1,
);
check(
  "cover stepping and cutoff follow the band formula",
  close(coverStepped(0, 20), 0.05) &&
    close(coverStepped(0.5, 20), 0.55) &&
    close(coverStepped(0.999, 20), 1) &&
    close(coverCutoff(0.5, 0.26), 0.76 / 1.26),
);
const cutoff = coverCutoff(coverStepped(rank, settings.popSteps), settings.band);
const progress = 0.3;
const edge = coverEdge(cutoff, progress, settings.band);
const edgeStep = coverEdgeStep(edge, settings.shrinkSteps);
check(
  "cover edge shrinks in steps and rounds to the pitch radius",
  edge >= 0 && edge <= 1 &&
    close(edgeStep * settings.shrinkSteps, Math.floor(edge * settings.shrinkSteps)) &&
    close(coverRadius(edgeStep, 11), radiusCurve(edgeStep) * 11) &&
    coverEdge(cutoff, cutoff, settings.band) === 0,
);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
