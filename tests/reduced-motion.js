const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { createGL, createPage } = require("./webgl-stub");

const { gl, stats } = createGL();
const viewport = {
  width: 1200,
  height: 800,
  pixelRatio: 2,
  scrollHeight: 2400,
  frames: 5,
  reducedMotion: true,
};
const page = createPage(gl, viewport);

vm.runInContext(
  fs.readFileSync(path.join(__dirname, "app-bundle.js"), "utf8"),
  vm.createContext(page.context),
);

const session = page.context.start();

let failures = 0;

function check(name, condition) {
  if (condition) {
    console.log("ok   " + name);
  } else {
    console.error("FAIL " + name);
    failures += 1;
  }
}

check("start returns a session", session && session.renderer);
check("the canvas takes the device resolution", page.canvas.width === 2400);
check("reduced motion requests one frame", page.frameCount() === 1);
check("the static frame draws", stats.draws > 0);
check(
  "the reduced-motion query is requested",
  page.motionQueries.length === 1 &&
    page.motionQueries[0].media === "(prefers-reduced-motion: reduce)",
);
check(
  "a change listener is registered",
  page.motionListenerCount() === 1,
);
check("nothing reported an error", page.errors.length === 0);

const initialModel = stats.lastModel.slice();
const drawsBeforeDrag = stats.draws;
function pointer(type, x, y) {
  const event = {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    clientX: x,
    clientY: y,
    preventDefault() {},
  };
  for (const listener of page.canvasListeners[type] || []) listener(event);
}
pointer("pointerdown", 600, 400);
pointer("pointermove", 680, 400);
check(
  "reduced motion starts a drag without rotating on the threshold move",
  session.dragging === true &&
    page.frameCount() === 1 &&
    session.dragRotation.every((value, index) => value === [0, 0, 0, 1][index]) &&
    session.dragTarget.every((value, index) => value === [0, 0, 0, 1][index]) &&
    stats.lastModel.every((value, index) =>
      Math.abs(value - initialModel[index]) < 1e-9),
);
check("the first drag hides the hint", page.hint.hidden === true);
pointer("pointermove", 740, 400);
check(
  "reduced motion redraws the static frame immediately with drag",
  stats.draws > drawsBeforeDrag &&
    session.dragRotation.some((value, index) => value !== [0, 0, 0, 1][index]) &&
    stats.lastModel.some((value, index) => Math.abs(value - initialModel[index]) > 1e-4),
);
check(
  "reduced drag sets rotation directly from target",
  session.dragRotation.every((value, index) =>
    Math.abs(value - session.dragTarget[index]) < 1e-9),
);
const draggedModel = stats.lastModel.slice();
pointer("pointerup", 740, 400);
check(
  "reduced drag ends on pointerup without coasting",
  session.dragging === false && session.coasting === false &&
    session.dragVelocity.every((value) => value === 0),
);
check("reduced drag keeps spin-seconds at zero", session.spinSeconds === 0);

const drawsBeforeResize = stats.draws;
page.resize();
check("resize re-renders statically", stats.draws > drawsBeforeResize);
check("resize does not start a loop", page.frameCount() === 1);
check("resize reports no error", page.errors.length === 0);
check(
  "resize keeps the dragged pose",
  stats.lastModel.every((value, index) => Math.abs(value - draggedModel[index]) < 1e-6),
);

viewport.frames = 10;
page.setReducedMotion(false);
check(
  "switching to no-preference resumes the loop",
  session.reducedMotion === false && page.frameCount() === 10 &&
    session.dragRotation.some((value, index) => value !== [0, 0, 0, 1][index]),
);

const drawsBeforeReduce = stats.draws;
viewport.frames = 12;
page.setReducedMotion(true);
check(
  "switching back to reduce renders one static frame",
  session.reducedMotion === true &&
    page.frameCount() === 11 &&
    stats.draws > drawsBeforeReduce,
);
check("no errors after preference changes", page.errors.length === 0);

if (page.errors.length > 0) {
  console.error(page.errors.join("\n"));
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
