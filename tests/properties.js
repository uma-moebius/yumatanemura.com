const fs = require("fs");
const path = require("path");
const vm = require("vm");

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, "bundle.js"), "utf8"), context);

const {
  makeSettings,
  buildCells,
  buildGeometry,
  sceneDescription,
  autoRotation,
  axisAngleQuaternion,
  quaternionMatrix,
  quaternionMultiply,
  multiply,
  normalize,
  smoothStep,
  pitchFor,
  stageSize,
  ratioStage,
  gridStage,
  halftonePasses,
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

function close(a, b, tolerance = 1e-6) {
  return Math.abs(a - b) <= tolerance;
}

function matrix3(m) {
  return [
    [m[0], m[4], m[8]],
    [m[1], m[5], m[9]],
    [m[2], m[6], m[10]],
  ];
}

function determinant3(a) {
  return a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
       - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
       + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
}

function orthonormalityError(a) {
  let worst = 0;
  for (let i = 0; i < 3; ++i) {
    for (let j = 0; j < 3; ++j) {
      const dot = a[i][0] * a[j][0] + a[i][1] * a[j][1] + a[i][2] * a[j][2];
      worst = Math.max(worst, Math.abs(dot - (i === j ? 1 : 0)));
    }
  }
  return worst;
}

function relativeAngle(a, b) {
  let trace = 0;
  for (let i = 0; i < 3; ++i) {
    for (let k = 0; k < 3; ++k) {
      trace += a[k][i] * b[k][i];
    }
  }
  return Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2)));
}

function projectedCenter(viewProjection) {
  return [
    viewProjection[12] / viewProjection[15],
    viewProjection[13] / viewProjection[15],
  ];
}

const settings = makeSettings();
const scene = settings.scene;
const post = settings.post;
const divisions = scene.divisions;
const cells = buildCells(divisions, scene.shatter);
const world = { scene, cells };
const rotation = (seconds) => autoRotation(seconds, scene.rotation);

check("cells = divisions^3", cells.length === divisions ** 3);

const cellMean = [0, 0, 0];
for (const cell of cells) {
  for (let i = 0; i < 3; ++i) cellMean[i] += cell.center[i];
}
check("cell layout is centred", cellMean.every((value) => Math.abs(value) < 1e-12));

const geometry = buildGeometry();
check("cube has 36 indices", geometry.indices.length === 36);
check(
  "cube fits in the unit range",
  Math.max(...geometry.positions.map(Math.abs)) <= 1 + 1e-12,
);

const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.45, 1, 0.3], [1, 1, 1]];
let orthonormal = true;
let determinant = true;
for (const axis of axes) {
  for (const angle of [0.1, 1.2, 3.0, 6.0, -2.4]) {
    const matrix = matrix3(quaternionMatrix(axisAngleQuaternion(normalize(axis), angle)));
    orthonormal = orthonormal && orthonormalityError(matrix) < 1e-6;
    determinant = determinant && close(determinant3(matrix), 1, 1e-6);
  }
}
check("quaternion matrices are orthonormal", orthonormal);
check("quaternion matrices have determinant 1", determinant);

const qa = axisAngleQuaternion(normalize([0.2, 1, 0.4]), 0.9);
const qb = axisAngleQuaternion(normalize([1, 0.1, 0.3]), 2.1);
const composed = quaternionMatrix(quaternionMultiply(qa, qb));
const product = multiply(quaternionMatrix(qa), quaternionMatrix(qb));
let compositionError = 0;
for (let i = 0; i < 16; ++i) {
  compositionError = Math.max(compositionError, Math.abs(composed[i] - product[i]));
}
check("quaternion composition matches matrix product", compositionError < 1e-5);

const viewports = [[1200, 800], [390, 844], [1001, 777], [2560, 1080]];
for (const [width, height] of viewports) {
  for (const progress of [0, 0.5, 1]) {
    const description = sceneDescription(3.7, progress, width, height, world);
    const [x, y] = projectedCenter(description.viewProjection);
    check(
      `cube centre stays at the viewport centre (${width}x${height} @ ${progress})`,
      Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6,
    );
  }
}

check(
  "solid cube is a single model",
  sceneDescription(0, 0, 1200, 800, world).models.length === 1,
);
check(
  "the subject radius follows the resting cube",
  sceneDescription(0, 1, 1470, 800, world).subject >
    sceneDescription(0, 1, 390, 844, world).subject,
);
check(
  "exploded cube is one model per cell",
  sceneDescription(0, 1, 1200, 800, world).models.length === cells.length,
);

const atZero = matrix3(rotation(0));

const transformNormal = (matrix, vector) => matrix.map((row) =>
  row[0] * vector[0] + row[1] * vector[1] + row[2] * vector[2],
);
const front = transformNormal(atZero, [0, 0, 1]);
const left = transformNormal(atZero, [-1, 0, 0]);
const top = transformNormal(atZero, [0, 1, 0]);
const right = transformNormal(atZero, [1, 0, 0]);
const bottom = transformNormal(atZero, [0, -1, 0]);
check(
  "t=0 shows the front, left side and top",
  front[2] > 0.5 && left[2] > 0.2 && top[2] > 0.1 &&
    right[2] < 0 && bottom[2] < 0,
);

const period = scene.rotation.swayPeriod;
check(
  "rotation sways away from the base pose",
  relativeAngle(atZero, matrix3(rotation(period / 4))) > 0.01,
);

const swayLimit = scene.rotation.swayYaw + scene.rotation.swayTilt + 1e-6;
let maxAngleFromBase = 0;
for (let index = 0; index < 2000; ++index) {
  const seconds = index * 0.37;
  maxAngleFromBase = Math.max(
    maxAngleFromBase,
    relativeAngle(atZero, matrix3(rotation(seconds))),
  );
  const longSeconds = 1000 + index * 137.13;
  maxAngleFromBase = Math.max(
    maxAngleFromBase,
    relativeAngle(atZero, matrix3(rotation(longSeconds))),
  );
}
check("rotation stays within the sway bound forever", maxAngleFromBase <= swayLimit);

let periodicError = 0;
for (const seconds of [0, 1.3, 100, 4321.7]) {
  const before = matrix3(rotation(seconds));
  const after = matrix3(rotation(seconds + period));
  for (let i = 0; i < 3; ++i) {
    for (let j = 0; j < 3; ++j) {
      periodicError = Math.max(periodicError, Math.abs(before[i][j] - after[i][j]));
    }
  }
}
check("rotation repeats without accumulating", periodicError < 1e-6);

check("smooth-step clamps below", smoothStep(0.2, 0.8, 0.1) === 0);
check("smooth-step clamps above", smoothStep(0.2, 0.8, 0.9) === 1);

const rebuilt = buildCells(divisions, scene.shatter);
check(
  "cell generation is deterministic",
  JSON.stringify(cells) === JSON.stringify(rebuilt),
);

const pitch = pitchFor(1200, post.cellCount);
check(
  "pitch follows the configured cell count",
  pitch === Math.max(1, Math.floor(1200 / post.cellCount + 0.5)),
);

for (const [ratio, expected] of [
  [1, [1200, 800]],
  [0.5, [600, 400]],
  [0.25, [300, 200]],
]) {
  const size = stageSize(ratioStage(ratio), 1200, 800, pitch);
  check(
    `ratio stage ${ratio} scales the device resolution`,
    size.width === expected[0] && size.height === expected[1],
  );
}

const gridAngle = (post.gridAngle * Math.PI) / 180;
const gridCosine = Math.abs(Math.cos(gridAngle));
const gridSine = Math.abs(Math.sin(gridAngle));

const cellStage = stageSize(gridStage(gridAngle), 1200, 800, pitch);
check(
  "cell stage is even sized",
  cellStage.width % 2 === 0 && cellStage.height % 2 === 0,
);
check(
  "cell stage covers the rotated diagonal width",
  cellStage.width * pitch >= 1200 * gridCosine + 800 * gridSine,
);
check(
  "cell stage covers the rotated diagonal height",
  cellStage.height * pitch >= 1200 * gridSine + 800 * gridCosine,
);
check(
  "45 degree bounding box is square",
  cellStage.width === cellStage.height,
);

const unrotatedStage = stageSize(gridStage(0), 1200, 800, pitch);
check(
  "unrotated cell stage covers the viewport",
  unrotatedStage.width * pitch >= 1200 && unrotatedStage.height * pitch >= 800,
);

const tallStage = stageSize(gridStage(gridAngle), 390, 844, pitchFor(390, post.cellCount));
const tallPitch = pitchFor(390, post.cellCount);
check(
  "portrait viewports are covered too",
  tallStage.width * tallPitch >= 390 * gridCosine + 844 * gridSine &&
    tallStage.height * tallPitch >= 390 * gridSine + 844 * gridCosine,
);

const passes = halftonePasses(settings);
check("halftone pipeline has six passes", passes.length === 6);
check(
  "halftone starts with a full-resolution tone pass",
  passes[0].stage.kind === "ratio" && passes[0].stage.ratio === 1,
);
check(
  "halftone draws its dots at full resolution",
  passes[3].stage.kind === "ratio" && passes[3].stage.ratio === 1,
);
check("halftone averages into a grid stage", passes[2].stage.kind === "grid");
check(
  "the dot pass keeps mipmaps so the frost can read its density",
  passes[3].mipmaps === true,
);
check(
  "blur passes run along both axes",
  JSON.stringify(passes[0].uniforms.uDirection) === "[1,0]" &&
    JSON.stringify(passes[1].uniforms.uDirection) === "[0,1]",
);
check(
  "levels are applied once before blurring",
  passes[0].uniforms.uLevels === 1 && passes[1].uniforms.uLevels === 0,
);
check(
  "levels are exposed as tunable uniforms",
  typeof passes[0].uniforms.uBlack === "number" &&
    typeof passes[0].uniforms.uWhite === "number",
);
check(
  "halftone rotates the grid by the configured angle",
  passes[2].uniforms.uGridAngle === post.gridAngle &&
    passes[3].uniforms.uGridAngle === post.gridAngle,
);
check(
  "only the vertical tone pass feeds mipmaps",
  !passes[0].mipmaps && passes[1].mipmaps,
);
check(
  "frost sits between the dots and the grain",
  passes[4].stage.kind === "ratio" &&
    passes[4].uniforms.uAperture === post.frost.aperture &&
    passes[4].uniforms.uBlur === post.frost.blur &&
    passes[4].uniforms.uSheetDensity === post.frost.sheetDensity,
);
check(
  "grain runs last and keeps the two-colour palette",
  passes[5].uniforms.uRagged === post.ragged &&
    passes[5].uniforms.uDust === post.dust &&
    passes[5].uniforms.uDropout === post.dropout &&
    passes[5].uniforms.uPaper === post.paper &&
    passes[5].uniforms.uInk === post.ink,
);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
