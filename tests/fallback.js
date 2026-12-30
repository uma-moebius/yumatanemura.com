const fs = require("fs");
const path = require("path");
const vm = require("vm");

const calls = [];
const fallback = { hidden: true };
const body = { textContent: "original" };
const rootClasses = new Set();
const root = {
  classList: {
    add(name) {
      rootClasses.add(name);
    },
  },
};
const canvas = {
  getContext(type, attributes) {
    calls.push({ type, attributes });
    return null;
  },
  addEventListener() {},
};

const context = {
  console: { log() {}, error() {} },
  document: {
    getElementById(id) {
      return id === "scene-fallback" ? fallback : canvas;
    },
    body,
    documentElement: root,
  },
  window: {},
};

vm.runInContext(
  fs.readFileSync(path.join(__dirname, "app-bundle.js"), "utf8"),
  vm.createContext(context),
);

const session = context.start();

let failures = 0;

function check(name, condition) {
  if (condition) {
    console.log("ok   " + name);
  } else {
    console.error("FAIL " + name);
    failures += 1;
  }
}

check("only WebGL2 is requested", calls.length === 1 && calls[0].type === "webgl2");
check(
  "the context is created without alpha",
  calls.length === 1 && calls[0].attributes.alpha === false,
);
check("start returns null", session === null);
check("the fallback is shown", fallback.hidden === false);
check("the root is marked as scene-failed", rootClasses.has("scene-failed"));
check("the page is not replaced", body.textContent === "original");

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
