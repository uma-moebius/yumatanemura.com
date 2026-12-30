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
  page.counts.getElementById === 3,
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
check(
  "pointer drag listeners are registered on the canvas",
  ["pointerdown", "pointermove", "pointerup", "pointercancel"].every(
    (type) => (page.canvasListeners[type] || []).length === 1,
  ),
);
check("the drag hint is shown after startup", page.hint.hidden === false);
page.dispatchWindow("scroll");
check("scrolling hides the drag hint", page.hint.hidden === true);
const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "..", "public", "style.css"), "utf8");
check(
  "the drag hint starts hidden in markup",
  /id="drag-hint"[^>]*\bhidden\b/.test(html) &&
    html.includes('aria-hidden="true">Scroll.</span>'),
);
check(
  "the drag hint has quiet fixed styling",
  css.includes(".drag-hint") &&
    css.includes("pointer-events: none") &&
    css.includes("mix-blend-mode: difference") &&
    css.includes("opacity: 0.65"),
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
