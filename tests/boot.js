const fs = require("fs");
const path = require("path");
const vm = require("vm");

const pages = ["home", "about", "media"];
const state = {};
const items = pages.map((page) => ({
  dataset: { page },
  classList: {
    toggle(name, value) {
      state[page + ":" + name] = value;
    },
  },
}));

const about = { id: "about" };
let startArguments = null;
let observerCallback = null;
let observerOptions = null;
let observed = null;

const context = {
  start(...args) {
    startArguments = args;
  },
  document: {
    querySelectorAll() {
      return items;
    },
    getElementById(id) {
      return id === "about" ? about : null;
    },
  },
  IntersectionObserver: function (callback, options) {
    observerCallback = callback;
    observerOptions = options;
    this.observe = (target) => {
      observed = target;
    };
  },
};

const publicDirectory = path.join(__dirname, "..", "public");
const bootPath = path.join(publicDirectory, "boot.js");

function runBoot(context) {
  const sandbox = vm.createContext(context);
  vm.runInContext(fs.readFileSync(bootPath, "utf8"), sandbox);
}

runBoot(context);

let failures = 0;

function check(name, condition) {
  if (condition) {
    console.log("ok   " + name);
  } else {
    console.error("FAIL " + name);
    failures += 1;
  }
}

check(
  "start is called without arguments",
  Array.isArray(startArguments) && startArguments.length === 0,
);
const pageHtml = fs.readFileSync(path.join(publicDirectory, "index.html"), "utf8");
const scriptSources = [...pageHtml.matchAll(/<script src="([^"]+)"><\/script>/g)].map(
  (match) => match[1],
);
check(
  "the page loads only the generated scene and boot scripts in order",
  JSON.stringify(scriptSources) === JSON.stringify(["/scene.js", "/boot.js"]),
);
const publicScripts = fs
  .readdirSync(publicDirectory)
  .filter((name) => name.endsWith(".js"))
  .sort();
check(
  "public ships only the generated scene and boot scripts",
  JSON.stringify(publicScripts) === JSON.stringify(["boot.js", "scene.js"]),
);
check(
  "the generated boot script owns the cover, media, wall, hello and wheel setups",
  typeof context.setupAboutCover === "function" &&
    typeof context.setupMedia === "function" &&
    typeof context.setupWallLayout === "function" &&
    typeof context.setupHello === "function" &&
    typeof context.setupWheelScroll === "function",
);
const generatedBoot = fs.readFileSync(bootPath, "utf8");
for (const name of [
  "setupAboutCover",
  "setupMedia",
  "setupWallLayout",
  "setupHello",
  "setupWheelScroll",
]) {
  check(
    name + " is defined and invoked once in generated boot",
    (generatedBoot.match(new RegExp("function " + name + "\\(", "g")) || []).length === 1 &&
      (generatedBoot.match(new RegExp("^" + name + "\\(\\);$", "gm")) || []).length === 1,
  );
}
const invocationOrder = [
  ["start", generatedBoot.indexOf("start();")],
  ["nav", generatedBoot.indexOf("document.querySelectorAll('[data-page]')")],
  ["cover", generatedBoot.indexOf("setupAboutCover();")],
  ["media", generatedBoot.indexOf("setupMedia();")],
  ["wall", generatedBoot.indexOf("setupWallLayout();")],
  ["hello", generatedBoot.indexOf("setupHello();")],
  ["wheel", generatedBoot.indexOf("setupWheelScroll();")],
];
check(
  "the generated boot invokes start, nav, cover, media, wall, hello and wheel in order",
  invocationOrder.every(([, position]) => position >= 0) &&
    invocationOrder.every(
      ([, position], index) => index === 0 || position > invocationOrder[index - 1][1],
    ),
);
check(
  "media setup is invoked before wall setup, which runs before hello setup",
  generatedBoot.indexOf("setupMedia();") >= 0 &&
    generatedBoot.indexOf("setupMedia();") < generatedBoot.indexOf("setupWallLayout();") &&
    generatedBoot.indexOf("setupWallLayout();") < generatedBoot.indexOf("setupHello();"),
);
check("about is observed", observed === about);
check(
  "the observer watches the viewport centre",
  observerOptions && observerOptions.rootMargin === "-50% 0px -50% 0px",
);
check("the observer callback exists", typeof observerCallback === "function");

if (observerCallback) {
  observerCallback([{ isIntersecting: true }]);
  check(
    "about becomes current when it crosses the centre",
    state["about:index__item--current"] === true &&
      state["home:index__item--current"] === false,
  );

  observerCallback([{ isIntersecting: false }]);
  check(
    "home becomes current when about leaves the centre",
    state["home:index__item--current"] === true &&
      state["about:index__item--current"] === false,
  );
}

const nullContext = {
  start() {},
  document: {
    querySelectorAll() {
      return [];
    },
    getElementById() {
      return null;
    },
  },
  IntersectionObserver: function () {
    throw new Error("observer must not be created without about");
  },
};

try {
  runBoot(nullContext);
  check("missing about is ignored", true);
} catch (error) {
  console.error(error);
  check("missing about is ignored", false);
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
