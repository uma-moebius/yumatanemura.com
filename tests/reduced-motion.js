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

const drawsBeforeResize = stats.draws;
page.resize();
check("resize re-renders statically", stats.draws > drawsBeforeResize);
check("resize does not start a loop", page.frameCount() === 1);
check("resize reports no error", page.errors.length === 0);

viewport.frames = 10;
page.setReducedMotion(false);
check(
  "switching to no-preference resumes the loop",
  session.reducedMotion === false && page.frameCount() === 10,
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
