const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { createGL, createPage } = require("./webgl-stub");

const { gl, stats } = createGL();
const page = createPage(gl, {
  width: 1200,
  height: 800,
  pixelRatio: 2,
  scrollHeight: 2400,
  frames: 3,
});

page.context.window.scrollY = 800;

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
check("frames are requested", page.frameCount() > 0);
check("scene and passes draw", stats.draws >= page.frameCount());
check("uniforms are applied", stats.uniforms > 0);
check(
  "layout is measured once",
  page.counts.clientWidth === 1 && page.counts.clientHeight === 1,
);
check(
  "viewport is measured once",
  page.counts.innerHeight === 1 &&
    page.counts.devicePixelRatio === 1 &&
    page.counts.offsetHeight === 1,
);
check(
  "elements are looked up only during setup",
  page.counts.getElementById === 2,
);
check(
  "scene erosion uniforms are never applied",
  ["uErodeRange", "uErodeDuration", "uCellHalf", "uCell", "uCellCenter"].every(
    (name) => (stats.uniformCalls[name] || 0) === 0,
  ),
);
check(
  "cell pop gate uniforms are applied every frame",
  stats.uniformCalls.uProgress >= page.frameCount() &&
    [
      "uPopRange",
      "uPopJitter",
      "uPopReach",
      "uPopSteps",
      "uPopGroup",
      "uPopBlob",
      "uPopNoiseScale",
    ].every(
      (name) => stats.uniformCalls[name] === page.frameCount(),
    ),
);
check("nothing reported an error", page.errors.length === 0);

if (page.errors.length > 0) {
  console.error(page.errors.join("\n"));
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
