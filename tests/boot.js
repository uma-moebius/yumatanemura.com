const fs = require("fs");
const path = require("path");
const vm = require("vm");

const pages = ["home", "about", "works"];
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

vm.runInContext(
  fs.readFileSync(path.join(__dirname, "..", "public", "boot.js"), "utf8"),
  vm.createContext(context),
);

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
  "start is called with key/value arguments",
  startArguments &&
    startArguments[0] === "progress-element" &&
    startArguments[1] === "scene-spacer",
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
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "public", "boot.js"), "utf8"),
    vm.createContext(nullContext),
  );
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
