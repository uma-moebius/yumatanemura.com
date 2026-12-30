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
  sceneParameters,
  cellModel,
  cellOnset,
  cellOnsetScale,
  cellDecay,
  autoRotation,
  axisAngleQuaternion,
  quaternionMatrix,
  quaternionMultiply,
  multiply,
  normalize,
  arcballVector,
  arcballDelta,
  quaternionDot,
  quaternionSlerp,
  quaternionAxisAngle,
  angularVelocity,
  blendVelocity,
  decayVelocity,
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
const erosion = scene.erosion;
const world = {
  scene,
  cells,
  onsetScale: cellOnsetScale(cells, divisions, erosion),
};
const rotation = (seconds) => autoRotation(seconds, scene.rotation);

check("cells = divisions^3", cells.length === divisions ** 3);
check("frost settings are removed", post.frost === undefined);
check("paper is pure white", JSON.stringify(post.paper) === "[1,1,1]");
check("dust is disabled", post.dust === 0);
check(
  "erosion range overlaps morph and ends before full scroll",
  erosion.start >= 0 &&
    erosion.start < scene.morph.linesEnd &&
    erosion.start < scene.morph.spreadEnd &&
    scene.morph.spreadEnd < erosion.end &&
    erosion.end <= 0.82,
);
check(
  "pop gate settings stay in range",
  post.popJitter >= 0 && post.popJitter < 0.6 && post.popReach > 0 &&
    Number.isInteger(post.popSteps) && post.popSteps === 20 &&
    post.popSteps >= 8 && post.popSteps <= 32 &&
    Number.isInteger(post.popGroup) && post.popGroup === 2 &&
    post.popGroup >= 1 &&
    Number.isFinite(post.popBlob) && post.popBlob === 0.3 &&
    post.popBlob >= 0 && post.popBlob <= 0.6 &&
    Number.isFinite(post.popNoiseScale) && post.popNoiseScale === 0.06 &&
    post.popNoiseScale > 0,
);
check(
  "erosion timing and transforms stay in range",
  erosion.duration > 0 && erosion.duration < 0.7 &&
    erosion.jitter > 0 && erosion.jitter < 1 &&
    erosion.release > 0 && erosion.release <= 1 &&
    erosion.shrink > 0 && erosion.shrink < 1 &&
    erosion.spin >= 0,
);
check(
  "scatter stays within the viewport-scale range",
  scene.cameraSpread >= 0.1 && scene.cameraSpread <= 0.25 &&
    scene.morph.spreadEnd >= 0.62 && scene.morph.spreadEnd <= 0.75 &&
    scene.morph.push >= 1.6 && scene.morph.push <= 2.0 &&
    scene.morph.drift >= 0.35 && scene.morph.drift <= 0.5 &&
    post.popReach >= 0.85 && post.popReach <= 1.0,
);
check(
  "cells carry a finite phase",
  cells.every((cell) => Number.isFinite(cell.phase) && cell.phase >= 0 && cell.phase < 1),
);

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

const arcballCentre = arcballVector(0, 0);
const arcballRim = arcballVector(1.3, 0);
const arcballCorner = arcballVector(2, 2);
check(
  "arcball vectors stay unit length and clamp outside the sphere",
  close(Math.hypot(...arcballCentre), 1, 1e-9) &&
    close(arcballCentre[2], 1, 1e-9) &&
    close(Math.hypot(...arcballRim), 1, 1e-9) &&
    close(arcballRim[2], 0, 1e-9) &&
    close(arcballCorner[0], Math.SQRT1_2, 1e-9) &&
    close(arcballCorner[1], Math.SQRT1_2, 1e-9) &&
    close(arcballCorner[2], 0, 1e-9),
);
const sameArcball = arcballDelta([1, 0, 0], [1, 0, 0]);
check(
  "arcball delta of the same vector is identity",
  close(sameArcball[0], 0, 1e-9) &&
    close(sameArcball[1], 0, 1e-9) &&
    close(sameArcball[2], 0, 1e-9) &&
    close(sameArcball[3], 1, 1e-9),
);
const quarterTurn = arcballDelta([1, 0, 0], [0, 1, 0]);
const quarterMatrix = quaternionMatrix(quarterTurn);
check(
  "arcball delta of orthogonal vectors is a 90 degree rotation",
  close(quarterTurn[0], 0, 1e-9) &&
    close(quarterTurn[1], 0, 1e-9) &&
    close(quarterTurn[2], Math.SQRT1_2, 1e-9) &&
    close(quarterTurn[3], Math.SQRT1_2, 1e-9) &&
    close(quarterMatrix[0], 0, 1e-9) &&
    close(quarterMatrix[1], 1, 1e-9) &&
    close(quarterMatrix[2], 0, 1e-9),
);
const oppositeArcball = arcballDelta([1, 0, 0], [-1, 0, 0]);
const diagonalArcball = arcballDelta(normalize([1, 2, 3]), normalize([-2, 1, 0.5]));
check(
  "arcball delta is normalized",
  [quarterTurn, oppositeArcball, diagonalArcball].every((q) =>
    close(Math.hypot(...q), 1, 1e-9),
  ),
);

const slerpA = axisAngleQuaternion([0, 1, 0], 0.3);
const slerpB = axisAngleQuaternion([1, 0, 0], 1.2);
const slerpStart = quaternionSlerp(slerpA, slerpB, 0);
const slerpEnd = quaternionSlerp(slerpA, slerpB, 1);
const slerpMid = quaternionSlerp(slerpA, slerpB, 0.5);
const quaternionAngle = (a, b) =>
  2 * Math.acos(Math.min(1, Math.abs(quaternionDot(a, b))));
check(
  "quaternion slerp hits both endpoints",
  [0, 1, 2, 3].every((i) =>
    close(slerpStart[i], slerpA[i], 1e-9) &&
    close(slerpEnd[i], slerpB[i], 1e-9),
  ),
);
check(
  "quaternion slerp midpoint stays on the great circle",
  close(Math.hypot(...slerpMid), 1, 1e-9) &&
    close(quaternionAngle(slerpA, slerpMid) * 2,
          quaternionAngle(slerpA, slerpB), 1e-6) &&
    close(quaternionAngle(slerpMid, slerpB) * 2,
          quaternionAngle(slerpA, slerpB), 1e-6),
);
const slerpNegativeB = slerpB.map((value) => -value);
const slerpNegativeMid = quaternionSlerp(slerpA, slerpNegativeB, 0.5);
check(
  "quaternion slerp takes the shortest path for opposite signs",
  close(Math.abs(quaternionDot(slerpMid, slerpNegativeMid)), 1, 1e-6),
);
const slerpNear = quaternionSlerp(
  slerpA,
  quaternionMultiply(slerpA, axisAngleQuaternion([0, 0, 1], 1e-6)),
  0.5,
);
const slerpSame = quaternionSlerp(slerpA, slerpA, 0.5);
check(
  "quaternion slerp is stable near identity",
  slerpNear.every(Number.isFinite) &&
    close(Math.hypot(...slerpNear), 1, 1e-9) &&
    Math.abs(quaternionDot(slerpNear, slerpA)) > 0.999999 &&
    [0, 1, 2, 3].every((i) => close(slerpSame[i], slerpA[i], 1e-9)),
);

const identityAxisAngle = quaternionAxisAngle([0, 0, 0, 1]);
check(
  "quaternion axis-angle of identity is zero",
  close(identityAxisAngle[3], 0, 1e-9) &&
    close(identityAxisAngle[0], 0, 1e-9) &&
    close(identityAxisAngle[1], 0, 1e-9) &&
    close(identityAxisAngle[2], 0, 1e-9),
);
const quarterZ = axisAngleQuaternion([0, 0, 1], Math.PI / 2);
const extractedQuarter = quaternionAxisAngle(quarterZ);
const extractedFlipped = quaternionAxisAngle(quarterZ.map((value) => -value));
check(
  "quaternion axis-angle extracts axis and angle",
  close(extractedQuarter[0], 0, 1e-9) &&
    close(extractedQuarter[1], 0, 1e-9) &&
    close(extractedQuarter[2], 1, 1e-9) &&
    close(extractedQuarter[3], Math.PI / 2, 1e-9) &&
    close(extractedFlipped[2], 1, 1e-9) &&
    close(extractedFlipped[3], Math.PI / 2, 1e-9),
);
const zeroVelocity = angularVelocity([0, 0, 0, 1], 0.016, 8);
const quarterVelocity = angularVelocity(quarterZ, 0.5, 8);
const clampedVelocity = angularVelocity(quarterZ, 0.001, 8);
const zeroDtVelocity = angularVelocity(quarterZ, 0, 8);
check(
  "angular velocity extraction handles identity and zero dt",
  zeroVelocity.every((value) => close(value, 0, 1e-9)) &&
    zeroDtVelocity.every((value) => Number.isFinite(value) && close(value, 0, 1e-9)),
);
check(
  "angular velocity uses the rotation axis and clamps speed",
  close(quarterVelocity[0], 0, 1e-9) &&
    close(quarterVelocity[1], 0, 1e-9) &&
    close(quarterVelocity[2], Math.PI, 1e-6) &&
    close(Math.hypot(...clampedVelocity), 8, 1e-9) &&
    close(clampedVelocity[2], 8, 1e-9),
);
const blendedVelocity = blendVelocity([0, 0, 0], [2, 0, 0], 0.5);
const decayedVelocity = decayVelocity([4, 0, 0], 0.2, 5);
check(
  "drag velocity blends and decays",
  close(blendedVelocity[0], 1, 1e-9) &&
    close(decayedVelocity[0], 4 * Math.exp(-1), 1e-9) &&
    close(decayedVelocity[1], 0, 1e-9) &&
    close(decayedVelocity[2], 0, 1e-9),
);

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

const solidDescription = sceneDescription(0, 0, 1200, 800, world);
check(
  "solid cube is a single model",
  solidDescription.models.length === 1,
);
const explodedDescription = sceneDescription(0, 1, 1200, 800, world);
check(
  "exploded cube is one model per cell",
  explodedDescription.models.length === cells.length,
);
check(
  "scene description exposes no per-cell shader parameters",
  solidDescription.cellParams === undefined &&
    explodedDescription.cellParams === undefined,
);

check(
  "rotation settings replace sway with a constant spin",
  scene.rotation.baseYaw === 0.46 &&
    scene.rotation.baseTilt === 0.3 &&
    scene.rotation.baseRoll === 0.04 &&
    scene.rotation.spin === 0.05 &&
    scene.rotation.swayYaw === undefined &&
    scene.rotation.swayTilt === undefined &&
    scene.rotation.swayPeriod === undefined,
);

const atZero = matrix3(rotation(0));
const baseQuaternion = quaternionMultiply(
  quaternionMultiply(
    axisAngleQuaternion([0, 1, 0], scene.rotation.baseYaw),
    axisAngleQuaternion([1, 0, 0], scene.rotation.baseTilt),
  ),
  axisAngleQuaternion([0, 0, 1], scene.rotation.baseRoll),
);
const baseMatrix = matrix3(quaternionMatrix(baseQuaternion));
let baseError = 0;
for (let i = 0; i < 3; ++i) {
  for (let j = 0; j < 3; ++j) {
    baseError = Math.max(baseError, Math.abs(atZero[i][j] - baseMatrix[i][j]));
  }
}
check("t=0 matches the base 3/4 pose", baseError < 1e-9);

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

let maxSpinError = 0;
for (const seconds of [0, 0.7, 5, 33.3, 1000]) {
  for (const dt of [0.5, 2.3, 7.5, -1.2]) {
    const measured = relativeAngle(matrix3(rotation(seconds)),
                                   matrix3(rotation(seconds + dt)));
    maxSpinError = Math.max(maxSpinError,
                            Math.abs(measured - scene.rotation.spin * Math.abs(dt)));
  }
}
check("rotation advances at the configured constant spin", maxSpinError < 1e-5);

const afterThirty = relativeAngle(atZero, matrix3(rotation(30)));
check(
  "rotation keeps advancing without a sway bound",
  close(afterThirty, scene.rotation.spin * 30, 1e-6) &&
    afterThirty > 1.0 &&
    close(relativeAngle(matrix3(rotation(1000)), matrix3(rotation(1030))),
          scene.rotation.spin * 30, 1e-6),
);

const period = (2 * Math.PI) / scene.rotation.spin;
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
check("rotation repeats after one spin period", periodicError < 1e-6);
check("rotation is deterministic",
  JSON.stringify(rotation(12.3)) === JSON.stringify(rotation(12.3)));

const defaultDragDescription = sceneDescription(0, 0, 1200, 800, world);
const identityDragDescription =
  sceneDescription(0, 0, 1200, 800, world, [0, 0, 0, 1]);
let identityDragError = 0;
for (let i = 0; i < 16; ++i) {
  identityDragError = Math.max(
    identityDragError,
    Math.abs(defaultDragDescription.models[0][i] -
             identityDragDescription.models[0][i]),
  );
}
check("omitted drag keeps the existing pose", identityDragError < 1e-9);

const dragQuarterTurn = axisAngleQuaternion([1, 0, 0], Math.PI / 2);
const draggedDescription = sceneDescription(0, 0, 1200, 800, world, dragQuarterTurn);
const expectedDragMatrix =
  matrix3(quaternionMatrix(quaternionMultiply(dragQuarterTurn, baseQuaternion)));
const draggedMatrix = matrix3(draggedDescription.models[0]);
let dragCompositionError = 0;
for (let i = 0; i < 3; ++i) {
  for (let j = 0; j < 3; ++j) {
    dragCompositionError = Math.max(
      dragCompositionError,
      Math.abs(draggedMatrix[i][j] - expectedDragMatrix[i][j]),
    );
  }
}
check(
  "drag rotation pre-multiplies the pose",
  dragCompositionError < 1e-6,
);
const draggedFront = transformNormal(draggedMatrix, [0, 0, 1]);
const draggedTop = transformNormal(draggedMatrix, [0, 1, 0]);
const baseFront = transformNormal(atZero, [0, 0, 1]);
const baseTop = transformNormal(atZero, [0, 1, 0]);
const expectedDraggedFront = [baseFront[0], -baseFront[2], baseFront[1]];
const expectedDraggedTop = [baseTop[0], -baseTop[2], baseTop[1]];
check(
  "drag rotates the visible faces in camera space",
  expectedDraggedFront.every((value, i) => close(draggedFront[i], value, 1e-6)) &&
    expectedDraggedTop.every((value, i) => close(draggedTop[i], value, 1e-6)) &&
    relativeAngle(draggedMatrix, atZero) > 0.5,
);
const spinAtFive = axisAngleQuaternion([0, 1, 0], 5 * scene.rotation.spin);
const expectedDraggedSpin = matrix3(
  quaternionMatrix(
    quaternionMultiply(dragQuarterTurn,
                       quaternionMultiply(spinAtFive, baseQuaternion)),
  ),
);
const draggedSpinMatrix = matrix3(
  sceneDescription(5, 0, 1200, 800, world, dragQuarterTurn).models[0],
);
let draggedSpinError = 0;
for (let i = 0; i < 3; ++i) {
  for (let j = 0; j < 3; ++j) {
    draggedSpinError = Math.max(
      draggedSpinError,
      Math.abs(draggedSpinMatrix[i][j] - expectedDraggedSpin[i][j]),
    );
  }
}
check("drag composes with the auto spin in camera space", draggedSpinError < 1e-6);

check("smooth-step clamps below", smoothStep(0.2, 0.8, 0.1) === 0);
check("smooth-step clamps above", smoothStep(0.2, 0.8, 0.9) === 1);

const rebuilt = buildCells(divisions, scene.shatter);
check(
  "cell generation is deterministic",
  JSON.stringify(cells) === JSON.stringify(rebuilt),
);

const maxOf = (values) => Math.max(...values);
const minOf = (values) => Math.min(...values);
const meanOf = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const onsetScale = cellOnsetScale(cells, divisions, erosion);
const onsets = cells.map((cell) => cellOnset(cell, divisions, erosion, onsetScale));
const depthOf = (center) => {
  const reach = 1 - 1 / divisions;
  const extent = Math.max(...center.map(Math.abs));
  return Math.min(1, Math.max(0, 1 - extent / reach));
};
const onsetGroups = { outer: [], middle: [], centre: [] };
cells.forEach((cell, index) => {
  const depth = depthOf(cell.center);
  if (depth < 0.25) onsetGroups.outer.push(onsets[index]);
  else if (depth < 0.75) onsetGroups.middle.push(onsets[index]);
  else onsetGroups.centre.push(onsets[index]);
});
check(
  "every onset is finite and non-negative",
  onsets.every((value) => Number.isFinite(value) && value >= 0),
);
check(
  "every cell finishes eroding by full erode",
  onsets.every((value) => value + erosion.duration <= 1 + 1e-12),
);
check(
  "the last onset is normalized to 1 - duration",
  close(maxOf(onsets), 1 - erosion.duration, 1e-9) &&
    close(maxOf(onsets) + erosion.duration, 1, 1e-9) &&
    maxOf(onsets) + erosion.duration <= 1 + 1e-12,
);
check(
  "onsets are continuous across cells, not grouped by class",
  new Set(onsets.map((value) => value.toFixed(6))).size > cells.length * 0.8 &&
    new Set(onsetGroups.outer.map((value) => value.toFixed(6))).size > 10 &&
    new Set(onsetGroups.middle.map((value) => value.toFixed(6))).size > 3,
);
check(
  "outer and middle onset ranges overlap",
  maxOf(onsetGroups.outer) > minOf(onsetGroups.middle) &&
    maxOf(onsetGroups.middle) > minOf(onsetGroups.outer),
);
check(
  "outer cells erode earlier on average than middle cells",
  meanOf(onsetGroups.outer) < meanOf(onsetGroups.middle),
);
check(
  "middle cells erode earlier on average than the centre",
  meanOf(onsetGroups.middle) < meanOf(onsetGroups.centre),
);

check(
  "cell decay starts at zero and finishes at one",
  cellDecay(0, 0, erosion.duration) === 0 &&
    cellDecay(0, 1, erosion.duration) === 1 &&
    cellDecay(0.5, 0, erosion.duration) === 0 &&
    cellDecay(0.5, 1, erosion.duration) === 1,
);
let decayMonotonic = true;
let previousDecay = -1;
for (let index = 0; index <= 100; ++index) {
  const decay = cellDecay(0.3, index / 100, erosion.duration);
  decayMonotonic = decayMonotonic && decay >= previousDecay - 1e-12;
  previousDecay = decay;
}
check("cell decay is monotonic in erode", decayMonotonic);

check(
  "scene erode runs from zero to one",
  sceneParameters(0, scene, onsetScale).erode === 0 &&
    sceneParameters(erosion.end, scene, onsetScale).erode === 1,
);
check(
  "all cells are gone by the end of erosion",
  sceneParameters(erosion.end, scene, onsetScale).erode === 1 &&
    onsets.every(
      (onset) =>
        cellDecay(onset, sceneParameters(erosion.end, scene, onsetScale).erode,
                  erosion.duration) === 1,
    ),
);
const erodeAt = (progress) => sceneParameters(progress, scene, onsetScale).erode;
const allGoneAt = (progress) =>
  onsets.every((onset) =>
    cellDecay(onset, erodeAt(progress), erosion.duration) === 1,
  );
check(
  "the last cell is still decaying at p = .80",
  allGoneAt(0.8) === false &&
    onsets.some((onset) => cellDecay(onset, erodeAt(0.8), erosion.duration) < 1),
);
let lastGone = null;
for (let index = 0; index <= 10000; ++index) {
  const progress = index / 10000;
  if (allGoneAt(progress)) {
    lastGone = progress;
    break;
  }
}
check(
  "the last cell disappears near erosion.end",
  lastGone !== null && Math.abs(lastGone - erosion.end) <= 0.02,
);

const identityGroup = quaternionMatrix(axisAngleQuaternion([0, 1, 0], 0));
const progressSteps = [0, 0.1, 0.18, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.84, 0.9, 1];
let outwardMonotonic = true;
let shrinkMonotonic = true;
let positiveScale = true;
for (const cell of cells) {
  let previousDistance = -1;
  let previousScale = Infinity;
  for (const progress of progressSteps) {
    const model = cellModel(cell, identityGroup, sceneParameters(progress, scene, onsetScale));
    const distance = Math.hypot(model[12], model[13], model[14]);
    const scale = Math.hypot(model[0], model[1], model[2]);
    outwardMonotonic = outwardMonotonic && distance >= previousDistance - 1e-9;
    shrinkMonotonic = shrinkMonotonic && scale <= previousScale + 1e-6;
    positiveScale = positiveScale && scale > 0;
    previousDistance = distance;
    previousScale = scale;
  }
}
check("cells drift outward monotonically while eroding", outwardMonotonic);
check("cells shrink monotonically while eroding", shrinkMonotonic);
check("cells keep a positive size", positiveScale);

const bundle = fs.readFileSync(path.join(__dirname, "..", "public", "scene.js"), "utf8");
check(
  "scene shader keeps lighting without erosion or discard",
  bundle.includes("uLightDirection") &&
    !bundle.includes("discard") &&
    !bundle.includes("vLocal") &&
    !bundle.includes("hash3") &&
    !bundle.includes("uErodeRange") &&
    !bundle.includes("uErodeDuration") &&
    !bundle.includes("uCell"),
);
check(
  "cell shader pops whole dots in stepped beats",
  bundle.includes("uniform float uPopSteps;") &&
    bundle.includes("float stepped = (floor(rank * uPopSteps) + 1.0) / uPopSteps;") &&
    bundle.includes("float cutoff = mix(uPopRange.x, uPopRange.y, clamp(stepped, 0.0, 1.0));") &&
    bundle.includes("float alive = 1.0 - step(cutoff, uProgress)") &&
    bundle.includes("coverage * alive"),
);

const pitch = pitchFor(1200, post.cellCount);
check(
  "cell shader pops dots in square groups",
  bundle.includes("uniform float uPopGroup;") &&
    bundle.includes("float group = max(uPopGroup, 1.0);") &&
    bundle.includes("vec2 groupId = floor(index / group);") &&
    bundle.includes("vec2 groupCenter = (groupId + 0.5) * group - halfGrid;") &&
    bundle.includes("float radial = clamp(uPitch * length(groupCenter) / reach, 0.0, 1.0);") &&
    bundle.includes("float h = popHash(groupId + vec2(17.0, 31.0));") &&
    !bundle.includes("float radial = clamp(uPitch * length(q) / reach, 0.0, 1.0);"),
);

check(
  "cell shader mixes low frequency blob into pop rank",
  bundle.includes("uniform float uPopBlob;") &&
    bundle.includes("uniform float uPopNoiseScale;") &&
    bundle.includes("float popNoise(vec2 p)") &&
    bundle.includes("vec2 u = f * f * (3.0 - 2.0 * f);") &&
    bundle.includes("float blob = popNoise(groupCenter * uPopNoiseScale + vec2(7.3, 4.1));") &&
    bundle.includes("float base = mix(1.0 - radial, blob, uPopBlob);") &&
    bundle.includes("float rank = mix(base, h, uPopJitter);"),
);

check(
  "pitch follows the configured cell count",
  pitch === Math.max(1, Math.floor(1200 / post.cellCount + 0.5)) &&
    pitchFor(780, post.cellCount) === 6,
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
check("halftone pipeline has five passes", passes.length === 5);
check(
  "halftone starts with a full-resolution tone pass",
  passes[0].stage.kind === "ratio" && passes[0].stage.ratio === 1,
);
check(
  "halftone draws its dots at full resolution",
  passes[3].stage.kind === "ratio" && passes[3].stage.ratio === 1,
);
check("halftone averages into a grid stage", passes[2].stage.kind === "grid");
check("no pass needs mipmaps", passes.every((pass) => !pass.mipmaps));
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
  "cell pass carries its grid angle and pop gate",
  passes[2].uniforms.uGridAngle === post.gridAngle &&
    JSON.stringify(passes[2].uniforms.uPopRange) === "[0.18,0.82]" &&
    JSON.stringify(passes[2].uniforms.uPopRange) ===
      JSON.stringify([erosion.start, erosion.end]) &&
    passes[2].uniforms.uPopJitter === post.popJitter &&
    passes[2].uniforms.uPopReach === post.popReach &&
    passes[2].uniforms.uPopSteps === post.popSteps &&
    passes[2].uniforms.uPopGroup === post.popGroup &&
    passes[2].uniforms.uPopBlob === post.popBlob &&
    passes[2].uniforms.uPopNoiseScale === post.popNoiseScale,
);
check(
  "grain runs last and keeps the two-colour palette",
  passes[4].stage.kind === "ratio" &&
    passes[4].stage.ratio === 1 &&
    passes[4].uniforms.uRagged === post.ragged &&
    passes[4].uniforms.uDust === post.dust &&
    passes[4].uniforms.uDropout === post.dropout &&
    passes[4].uniforms.uPaper === post.paper &&
    passes[4].uniforms.uInk === post.ink,
);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
