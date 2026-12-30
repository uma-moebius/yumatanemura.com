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
  frames: 3,
  visibility: true,
};
const page = createPage(gl, viewport);

vm.runInContext(
  fs.readFileSync(path.join(__dirname, "app-bundle.js"), "utf8"),
  vm.createContext(page.context),
);

const session = page.context.start();

let failures = 0;

function check(name, condition, detail) {
  if (condition) {
    console.log("ok   " + name);
  } else {
    console.error(
      "FAIL " +
        name +
        (detail === undefined ? "" : " :: " + JSON.stringify(detail)),
    );
    failures += 1;
  }
}

check(
  "start returns a session with a renderer",
  session && session.renderer && session.visible === true,
);
const initialFrames = page.frameCount();
const initialDraws = stats.draws;
const initialSpin = session.spinSeconds;
check(
  "visible startup frames draw",
  initialFrames === 3 && initialDraws > 0 && initialSpin > 0,
  { initialFrames, initialDraws, initialSpin },
);
const observers = page.visibilityObservers();
check(
  "the scene spacer is observed once with a completion threshold",
  observers.length === 1 &&
    observers[0].targets.length === 1 &&
    typeof observers[0].targets[0].getBoundingClientRect === "function" &&
    observers[0].options.threshold > 0.3 &&
    observers[0].options.threshold < 800 / 2400,
  observers.map((observer) => ({
    targets: observer.targets.length,
    threshold: observer.options.threshold,
  })),
);

const renderer = session.renderer;
const glRef = session.gl;
const canvasRef = session.canvas;
session.coasting = true;
session.dragging = true;
session.dragPointerId = 1;
session.dragPointerType = "mouse";
session.dragVelocity = [1, 2, 3];
viewport.frames = 20;
page.setSceneIntersecting(false, 0);
check(
  "scrolling away pauses frames, stops drag and coast, and keeps GL resources",
  session.visible === false &&
    page.frameCount() === initialFrames &&
    stats.draws === initialDraws &&
    session.coasting === false &&
    session.dragging === false &&
    session.dragPointerId === null &&
    session.dragVelocity.every((value) => value === 0) &&
    session.renderer === renderer &&
    session.gl === glRef &&
    session.canvas === canvasRef,
  {
    frames: page.frameCount(),
    draws: stats.draws,
    visible: session.visible,
    dragging: session.dragging,
    coasting: session.coasting,
  },
);

page.resize();
const refreshed = page.visibilityObservers();
check(
  "resizing while offscreen keeps the loop paused and refreshes the observer",
  page.frameCount() === initialFrames &&
    stats.draws === initialDraws &&
    refreshed.length === 2 &&
    refreshed[0].connected === false &&
    refreshed[1].connected === true &&
    refreshed[1].targets.length === 1,
  {
    observers: refreshed.map((observer) => ({
      connected: observer.connected,
      targets: observer.targets.length,
    })),
  },
);

page.setSceneIntersecting(true, 1);
const resumedFrames = page.frameCount() - initialFrames;
check(
  "returning onscreen resumes the loop with the same resources and no spin jump",
  session.visible === true &&
    page.frameCount() === 20 &&
    stats.draws > initialDraws &&
    session.renderer === renderer &&
    session.gl === glRef &&
    session.canvas === canvasRef &&
    Math.abs(session.spinSeconds - (initialSpin + resumedFrames * 0.016)) <
      1e-9,
  {
    frames: page.frameCount(),
    spin: session.spinSeconds,
    expected: initialSpin + resumedFrames * 0.016,
  },
);
check("nothing reported an error", page.errors.length === 0, page.errors);

if (page.errors.length > 0) {
  console.error(page.errors.join("\n"));
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
