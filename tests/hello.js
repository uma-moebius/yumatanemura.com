const fs = require("fs");
const path = require("path");
const vm = require("vm");

const context = vm.createContext({});
for (const name of ["bundle.js", "boot-bundle.js"]) {
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, name), "utf8"),
    context,
  );
}

const {
  makeSettings,
  makeCoverSettings,
  helloMask,
  helloWipeProgress,
  helloExitProgress,
  helloMaskUrl,
  radiusCurve,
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

function close(a, b, tolerance = 1e-9) {
  return Math.abs(a - b) <= tolerance;
}

const settings = makeCoverSettings();
const post = makeSettings().post;

check(
  "hello settings share the cover scroll and halftone values",
  settings.helloStart === 0.74 &&
    settings.wipe === 0.6 &&
    settings.exit === 0.45 &&
    settings.band === 0.26 &&
    settings.shrinkSteps === 5 &&
    settings.jitter === 0.07 &&
    settings.blob === 0.12 &&
    settings.maxDpr === 2 &&
    settings.cellCount === 128 &&
    settings.popSteps === post.popSteps &&
    settings.popGroup === post.popGroup &&
    settings.popNoiseScale === post.popNoiseScale,
);

check(
  "hello wipe progress clamps the scroll range",
  helloWipeProgress(0.5, settings) === 0 &&
    helloWipeProgress(1, settings) === 0 &&
    close(helloWipeProgress(1.3, settings), 0.5) &&
    helloWipeProgress(1.6, settings) === 1 &&
    helloWipeProgress(2, settings) === 1,
);

check(
  "hello exit progress reverses the cover exit range",
  close(helloExitProgress(360, 360), 1) &&
    close(helloExitProgress(360, 180), 0.5) &&
    helloExitProgress(360, 0) === 0 &&
    helloExitProgress(360, 450) === 1 &&
    helloExitProgress(360, -10) === 0,
);

const desktop = {
  rect: {
    left: 524.2,
    top: 425.6,
    right: 916.2,
    bottom: 473.6,
    width: 392,
    height: 48,
  },
  width: 1440,
  height: 900,
  dpr: 1,
};
const desktopHiDpr = {
  rect: {
    left: 523.5,
    top: 425.25,
    right: 916.5,
    bottom: 473.75,
    width: 393,
    height: 48.5,
  },
  width: 1440,
  height: 900,
  dpr: 2,
};
const mobile = {
  rect: {
    left: 81.3,
    top: 400.1,
    right: 308.7,
    bottom: 436.1,
    width: 227.4,
    height: 36,
  },
  width: 390,
  height: 844,
  dpr: 3,
};
const small = {
  rect: {
    left: 20,
    top: 70,
    right: 300,
    bottom: 110,
    width: 280,
    height: 40,
  },
  width: 320,
  height: 200,
  dpr: 1.5,
};
const wide = {
  rect: {
    left: 1000,
    top: 500,
    right: 1560,
    bottom: 560,
    width: 560,
    height: 60,
  },
  width: 2560,
  height: 1080,
  dpr: 2,
};
const zero = {
  rect: { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
  width: 1440,
  height: 900,
  dpr: 1,
};

function mask(viewport, progress, reverse = false) {
  return helloMask(
    settings,
    progress,
    reverse,
    viewport.rect,
    viewport.width,
    viewport.height,
    viewport.dpr,
  );
}

const smallReverse = mask(small, 0.75, true);
check(
  "hello mask matches the single-dot reverse fixture",
  smallReverse.count === 1 &&
    smallReverse.svg ===
      '<svg xmlns="http://www.w3.org/2000/svg" width="280.00" height="40.00" viewBox="0 0 280.00 40.00"><g fill="#000"><circle cx="4.24" cy="39.43" r="0.60"/></g></svg>',
);

const desktopCases = [
  [0.1, false, 238],
  [0.25, false, 238],
  [0.5, false, 151],
  [0.6, false, 41],
  [0.75, false, 0],
  [0.1, true, 238],
  [0.5, true, 136],
  [0.6, true, 37],
  [0.9, true, 0],
];
check(
  "hello mask circle counts follow original wipe and reverse progress",
  desktopCases.every(([progress, reverse, count]) => {
    const result = mask(desktop, progress, reverse);
    return (
      result.count === count &&
      (count === 0
        ? result.svg === ""
        : (result.svg.match(/<circle /g) || []).length === count)
    );
  }),
);

check(
  "hello mask keeps mobile, pixel-ratio and wide geometry",
  mask(mobile, 0.1).count === 1036 &&
    mask(mobile, 0.5).count === 775 &&
    mask(mobile, 0.5, true).count === 751 &&
    mask(mobile, 0.75).count === 0 &&
    mask(desktopHiDpr, 0.25).count === 204 &&
    mask(desktopHiDpr, 0.5, true).count === 127 &&
    mask(wide, 0.25).count === 123 &&
    mask(wide, 0.5, true).count === 73,
);

check(
  "hello mask renders nothing for empty rects or completed progress",
  [0, 0.5, 1].every((progress) => {
    const result = mask(zero, progress, false);
    return result.count === 0 && result.svg === "";
  }) &&
    mask(desktop, 1, false).count === 0 &&
    mask(desktop, 1, false).svg === "" &&
    mask(desktop, 1, true).svg === "",
);

check(
  "hello mask full dots do not depend on reverse at the start",
  mask(desktop, 0, false).svg === mask(desktop, 0, true).svg &&
    mask(desktop, 0.5, false).svg !== mask(desktop, 0.5, true).svg &&
    mask(desktop, 0.5, false).count !== mask(desktop, 0.5, true).count,
);

const repeatA = mask(mobile, 0.35);
mask(desktop, 0.55, true);
const repeatB = mask(mobile, 0.35);
check(
  "hello mask output is deterministic",
  repeatA.count === repeatB.count && repeatA.svg === repeatB.svg,
);

check(
  "hello mask circle counts shrink with progress in both directions",
  [false, true].every((reverse) => {
    let previous = Infinity;
    for (let step = 0; step <= 20; step += 1) {
      const count = mask(desktop, step / 20, reverse).count;
      if (count > previous) return false;
      previous = count;
    }
    return previous === 0;
  }),
);

function radiiOf(result) {
  return [...result.svg.matchAll(/ r="([0-9]+\.[0-9]{2})"/g)].map(
    (match) => match[1],
  );
}
const circlePattern =
  /^<circle cx="-?[0-9]+\.[0-9]{2}" cy="-?[0-9]+\.[0-9]{2}" r="[0-9]+\.[0-9]{2}"\/>$/;
function circlesOf(result) {
  const inner = result.svg
    .replace(/^<svg [^>]*><g fill="#000">/, "")
    .replace(/<\/g><\/svg>$/, "");
  return inner.match(/<circle [^>]*\/>/g) || [];
}
const fullDesktop = mask(desktop, 0);
const fullNarrow = mask(
  { ...desktop, width: 1280, height: 720, dpr: 1 },
  0,
);
const fullMobile = mask(mobile, 0, false);
check(
  "hello mask SVG wrapper and circle format stay stable",
  fullDesktop.svg.startsWith(
    '<svg xmlns="http://www.w3.org/2000/svg" width="392.00" height="48.00" viewBox="0 0 392.00 48.00"><g fill="#000">',
  ) &&
    fullDesktop.svg.endsWith("</g></svg>") &&
    circlesOf(fullDesktop).length === fullDesktop.count &&
    circlesOf(fullDesktop).every((circle) => circlePattern.test(circle)),
);

check(
  "hello mask pitch clamps the pixel ratio and sets the full dot radius",
  new Set(radiiOf(fullDesktop)).size === 1 &&
    radiiOf(fullDesktop)[0] === (radiusCurve(1) * 11).toFixed(2) &&
    new Set(radiiOf(fullNarrow)).size === 1 &&
    radiiOf(fullNarrow)[0] === (radiusCurve(1) * 10).toFixed(2) &&
    new Set(radiiOf(fullMobile)).size === 1 &&
    radiiOf(fullMobile)[0] === (radiusCurve(1) * 6 / 2).toFixed(2),
);

check(
  "hello mask clamps pixel ratio and defaults missing ratios to one",
  JSON.stringify(mask(mobile, 0.4)) ===
    JSON.stringify(helloMask(settings, 0.4, false, mobile.rect, mobile.width, mobile.height, 2)) &&
    JSON.stringify(
      helloMask(settings, 0.4, false, desktop.rect, desktop.width, desktop.height, 0),
    ) ===
      JSON.stringify(
        helloMask(settings, 0.4, false, desktop.rect, desktop.width, desktop.height, 1),
      ) &&
    JSON.stringify(
      helloMask(settings, 0.4, false, desktop.rect, desktop.width, desktop.height, undefined),
    ) ===
      JSON.stringify(
        helloMask(settings, 0.4, false, desktop.rect, desktop.width, desktop.height, 1),
      ),
);

const sample = mask(mobile, 0.25);
const encoded = Buffer.from(sample.svg, "binary").toString("base64");
const url = helloMaskUrl(encoded);
check(
  "hello mask data URL wraps the base64 SVG",
  url === 'url("data:image/svg+xml;base64,' + encoded + '")' &&
    /^url\("data:image\/svg\+xml;base64,[A-Za-z0-9+/]+=*"\)$/.test(url) &&
    Buffer.from(url.slice(url.indexOf(",") + 1, -2), "base64").toString("binary") ===
      sample.svg,
);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
