const fs = require("fs");
const path = require("path");
const vm = require("vm");

const context = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "boot-bundle.js"), "utf8"),
  context,
);

const {
  wallModeSettings,
  wallLayout,
  wallLayoutMode,
  wallIdHash,
  wallCandidateOrders,
  wallPackCandidate,
  wallLayoutScore,
  wallAffinityKeys,
  wallAffinityGroups,
  wallAffinityPenalty,
} = context;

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

function close(a, b, tolerance = 1e-6) {
  return Math.abs(a - b) <= tolerance;
}

const indexPath = path.join(__dirname, "..", "public", "index.html");
const indexHtml = fs.readFileSync(indexPath, "utf8");

function splitClasses(value) {
  return (value || "").trim().split(/\s+/).filter(Boolean);
}

function parseAttributes(source) {
  const attrs = Object.create(null);
  const pattern =
    /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const name = match[1].toLowerCase();
    if (!(name in attrs)) {
      attrs[name] = match[2] ?? match[3] ?? match[4] ?? "";
    }
  }
  return attrs;
}

function positiveDimension(value) {
  return /^\d+$/.test(value || "") && Number(value) > 0 ? Number(value) : 0;
}

function parseWall(source) {
  const groups = { a: [], b: [] };
  const entries = [];
  const issues = [];
  let pieceFigures = 0;
  let currentGroup = null;
  let groupDepth = 0;
  let openFigure = null;

  function finishFigure(figure) {
    const idClasses = figure.classes.filter((name) =>
      name.startsWith("media__piece--"),
    );
    if (idClasses.length !== 1) {
      issues.push("media__piece figure must have exactly one --<id> class");
    }
    const id = idClasses.length
      ? idClasses[0].slice("media__piece--".length)
      : "";
    if (!figure.img) {
      issues.push(`piece ${id || "?"}: missing img`);
    }
    if (figure.imgCount > 1) {
      issues.push(`piece ${id || "?"}: multiple img elements`);
    }
    const img = figure.img || {};
    const entry = {
      id,
      width: positiveDimension(img.width),
      height: positiveDimension(img.height),
      src: img.src ?? null,
      loading: img.loading ?? null,
      decoding: img.decoding ?? null,
    };
    if (Object.prototype.hasOwnProperty.call(figure.attrs, "data-size")) {
      entry.hint = figure.attrs["data-size"];
    }
    if (
      Object.prototype.hasOwnProperty.call(figure.attrs, "data-affinity")
    ) {
      entry.affinity = figure.attrs["data-affinity"];
    }
    entries.push(entry);
    if (currentGroup === "a" || currentGroup === "b") {
      const item = { id: entry.id, width: entry.width, height: entry.height };
      if (entry.hint !== undefined) item.hint = entry.hint;
      if (entry.affinity !== undefined) item.affinity = entry.affinity;
      groups[currentGroup].push(item);
    }
  }

  const tagPattern =
    /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let match;
  while ((match = tagPattern.exec(source)) !== null) {
    const closing = match[1] === "/";
    const tag = match[2].toLowerCase();
    const attrSource = closing ? "" : match[3];
    if (tag === "div") {
      if (!closing) {
        const attrs = parseAttributes(attrSource);
        const classes = splitClasses(attrs.class);
        if (classes.includes("media__group")) {
          if (currentGroup !== null) {
            issues.push("nested media__group container");
          }
          const groupClass = classes.find((name) =>
            name.startsWith("media__group--"),
          );
          const name = groupClass
            ? groupClass.slice("media__group--".length)
            : "";
          if (name !== "a" && name !== "b") {
            issues.push(`unknown media__group variant: ${name || "(none)"}`);
          }
          currentGroup = name;
          groupDepth = 1;
        } else if (currentGroup !== null) {
          groupDepth += 1;
        }
      } else if (currentGroup !== null) {
        groupDepth -= 1;
        if (groupDepth <= 0) {
          currentGroup = null;
          groupDepth = 0;
        }
      }
      continue;
    }
    if (tag === "figure") {
      if (!closing) {
        const attrs = parseAttributes(attrSource);
        const classes = splitClasses(attrs.class);
        if (classes.includes("media__piece")) {
          pieceFigures += 1;
          if (currentGroup === null) {
            issues.push("media__piece figure outside a media__group");
          }
          if (openFigure !== null) {
            issues.push("nested media__piece figures");
          }
          openFigure = { attrs, classes, img: null, imgCount: 0 };
        }
      } else if (openFigure !== null) {
        finishFigure(openFigure);
        openFigure = null;
      }
      continue;
    }
    if (tag === "img" && openFigure !== null) {
      openFigure.imgCount += 1;
      if (openFigure.img === null) {
        openFigure.img = parseAttributes(attrSource);
      }
    }
  }
  if (openFigure !== null) {
    issues.push("unclosed media__piece figure");
  }
  if (currentGroup !== null) {
    issues.push("unclosed media__group container");
  }
  return { groups, entries, issues, pieceFigures };
}

const parsedWall = parseWall(indexHtml);
const groups = parsedWall.groups;
const wallEntries = parsedWall.entries;
const wallIssues = parsedWall.issues;

check(
  "index.html: media wall parses into two nonempty groups",
  groups.a.length > 0 &&
    groups.b.length > 0 &&
    wallIssues.length === 0 &&
    parsedWall.pieceFigures === wallEntries.length,
  {
    a: groups.a.length,
    b: groups.b.length,
    figures: parsedWall.pieceFigures,
    entries: wallEntries.length,
    issues: wallIssues,
  },
);
check(
  "index.html: media wall has 36 pieces split 19 and 17",
  wallEntries.length === 36 &&
    groups.a.length === 19 &&
    groups.b.length === 17 &&
    parsedWall.pieceFigures === 36,
  {
    total: wallEntries.length,
    a: groups.a.length,
    b: groups.b.length,
    figures: parsedWall.pieceFigures,
  },
);
check(
  "index.html: every wall piece id is unique and well-formed",
  new Set(wallEntries.map((entry) => entry.id)).size === wallEntries.length &&
    wallEntries.every((entry) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)),
  wallEntries.map((entry) => entry.id),
);
check(
  "index.html: every wall image src is the media URL for its piece id",
  wallEntries.every(
    (entry) =>
      entry.src === `https://media.yumatanemura.com/${entry.id}.webp`,
  ),
  wallEntries
    .filter(
      (entry) =>
        entry.src !== `https://media.yumatanemura.com/${entry.id}.webp`,
    )
    .map((entry) => ({ id: entry.id, src: entry.src })),
);
check(
  "index.html: every wall image has positive integer width and height",
  wallEntries.every(
    (entry) =>
      Number.isInteger(entry.width) &&
      entry.width > 0 &&
      Number.isInteger(entry.height) &&
      entry.height > 0,
  ),
  wallEntries
    .filter((entry) => !(entry.width > 0 && entry.height > 0))
    .map((entry) => ({ id: entry.id, width: entry.width, height: entry.height })),
);
check(
  "index.html: every wall image is lazy-loaded and async-decoded",
  wallEntries.every(
    (entry) => entry.loading === "lazy" && entry.decoding === "async",
  ),
  wallEntries
    .filter(
      (entry) => entry.loading !== "lazy" || entry.decoding !== "async",
    )
    .map((entry) => ({
      id: entry.id,
      loading: entry.loading,
      decoding: entry.decoding,
    })),
);
const all = [...groups.a, ...groups.b];
const autoAll = all.map((item) => ({
  id: item.id,
  width: item.width,
  height: item.height,
}));

const desktop = wallModeSettings("desktop");
const mobile = wallModeSettings("mobile");

function aspectOf(item) {
  return item.aspect && item.aspect > 0
    ? item.aspect
    : item.width / item.height;
}

const TIER_KEYS = {
  xs: ["xsMin", "xsMax"],
  s: ["sMin", "sMax"],
  m: ["mMin", "mMax"],
  l: ["lMin", "lMax"],
  xl: ["xlMin", "xlMax"],
};

function areaRange(settings, item, aspect) {
  const hint = item.hint;
  if (hint && TIER_KEYS[hint]) {
    return [settings[TIER_KEYS[hint][0]], settings[TIER_KEYS[hint][1]]];
  }
  const cycle = settings.autoCycle;
  const hash = ((wallIdHash(item.id || "") % cycle) + cycle) % cycle;
  return aspect >= settings.autoAspect && hash !== 0
    ? [settings.autoLargeMin, settings.autoLargeMax]
    : [settings.autoSmallMin, settings.autoSmallMax];
}

function targetAreaFor(settings, item, width) {
  const aspect = aspectOf(item);
  const [low, high] = areaRange(settings, item, aspect);
  const resolution = settings.areaResolution;
  const steps = Math.max(1, resolution - 1);
  const bucket = ((wallIdHash(item.id || "") % resolution) + resolution) % resolution;
  const base = low + (high - low) * (bucket / steps);
  const rawScale = width / settings.refWidth;
  const scale = Math.min(rawScale, settings.maxScale || rawScale);
  return base * scale * scale;
}

function expectedSize(settings, item, width) {
  const aspect = aspectOf(item);
  const area = targetAreaFor(settings, item, width);
  const w = Math.sqrt(area * aspect);
  const h = Math.sqrt(area / aspect);
  const rawScale = width / settings.refWidth;
  const scale = Math.min(rawScale, settings.maxScale || rawScale);
  const cap = settings.heightCap * scale;
  const fit = Math.min(1, width / w, cap / h);
  return {
    w: w * fit,
    h: h * fit,
    area: area * fit * fit,
    targetArea: area,
    aspect,
    cap,
  };
}

function validate(label, result, width, gap, items) {
  const placements = result.placements;
  check(
    label + ": one placement per item in DOM order",
    placements.length === items.length &&
      placements.every((p, i) => p.id === items[i].id),
  );
  let positive = true;
  let inside = true;
  let finite = true;
  let maxBottom = 0;
  for (const p of placements) {
    finite =
      finite &&
      [p.x, p.y, p.w, p.h].every(
        (value) => typeof value === "number" && Number.isFinite(value),
      );
    positive = positive && p.w > 0 && p.h > 0;
    inside =
      inside &&
      p.x >= -1e-9 &&
      p.y >= -1e-9 &&
      p.x + p.w <= width + 1e-5 &&
      p.y + p.h <= result.height + 1e-5;
    maxBottom = Math.max(maxBottom, p.y + p.h);
  }
  check(label + ": finite positive dimensions", finite && positive);
  check(label + ": placements stay inside wall width and height", inside);
  check(
    label + ": group height matches the lowest actual piece bottom",
    items.length === 0
      ? result.height === 0
      : close(result.height, maxBottom, 1e-5),
    { height: result.height, maxBottom },
  );
  let overlap = null;
  let gapIssue = null;
  for (let i = 0; i < placements.length && !overlap && !gapIssue; i += 1) {
    for (let j = i + 1; j < placements.length; j += 1) {
      const a = placements[i];
      const b = placements[j];
      const ox =
        Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy =
        Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 1e-6 && oy > 1e-6) {
        overlap = [a.id, b.id, ox, oy];
        break;
      }
      if (ox > 1e-6) {
        const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
        if (dy < gap - 1e-4) {
          gapIssue = [a.id, b.id, "vertical", dy, gap];
          break;
        }
      }
      if (oy > 1e-6) {
        const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
        if (dx < gap - 1e-4) {
          gapIssue = [a.id, b.id, "horizontal", dx, gap];
          break;
        }
      }
    }
  }
  check(label + ": no placements overlap", overlap === null, overlap);
  check(label + ": adjacent pieces keep the configured gap", gapIssue === null, gapIssue);
}

check(
  "desktop and mobile modes keep distinct physical gaps, references and caps",
  desktop.gap === 12 &&
    mobile.gap === 9 &&
    desktop.refWidth === 1020 &&
    mobile.refWidth === 366 &&
    close(desktop.heightCap, 872.5714285714286) &&
    close(mobile.heightCap, 553.5),
  { desktop, mobile },
);
const RANGE_ORDER = [
  ["autoSmallMin", "autoSmallMax"],
  ["xsMin", "xsMax"],
  ["autoLargeMin", "autoLargeMax"],
  ["sMin", "sMax"],
  ["mMin", "mMax"],
  ["lMin", "lMax"],
  ["xlMin", "xlMax"],
];
for (const [label, settings] of [
  ["desktop", desktop],
  ["mobile", mobile],
]) {
  let nonOverlapping = true;
  let previousMax = 0;
  for (const [minKey, maxKey] of RANGE_ORDER) {
    const low = settings[minKey];
    const high = settings[maxKey];
    if (!(low > previousMax && high > low)) nonOverlapping = false;
    previousMax = high;
  }
  check(
    `${label}: area ranges are valid and non-overlapping in role order`,
    nonOverlapping,
    Object.fromEntries(RANGE_ORDER.map(([a, b]) => [a, [settings[a], settings[b]]])),
  );
  const mid = (minKey, maxKey) => (settings[minKey] + settings[maxKey]) / 2;
  check(
    `${label}: range midpoints preserve the tuned role centers`,
    (label === "desktop"
      ? close(mid("xlMin", "xlMax"), 391500) &&
        close(mid("lMin", "lMax"), 195000) &&
        close(mid("mMin", "mMax"), 82000) &&
        close(mid("xsMin", "xsMax"), 28000)
      : close(mid("xlMin", "xlMax"), 135000) &&
        close(mid("lMin", "lMax"), 70000) &&
        close(mid("mMin", "mMax"), 28000) &&
        close(mid("xsMin", "xsMax"), 10000)) &&
      (label === "desktop"
        ? settings.sMax <= 62000 && settings.sMin >= 47000
        : settings.sMax <= 24000 && settings.sMin >= 18000),
    Object.fromEntries(RANGE_ORDER.map(([a, b]) => [a, [settings[a], settings[b]]])),
  );
}
check(
  "xl ranges shrink by ten percent in both modes",
  desktop.xlMin === 337500 &&
    desktop.xlMax === 445500 &&
    mobile.xlMin === 117000 &&
    mobile.xlMax === 153000,
  {
    desktop: [desktop.xlMin, desktop.xlMax],
    mobile: [mobile.xlMin, mobile.xlMax],
  },
);

for (const [label, width, mode] of [
  ["desktop 1020", 1020, "desktop"],
  ["desktop 1000", 1000, "desktop"],
  ["mobile 366", 366, "mobile"],
  ["mobile 406", 406, "mobile"],
]) {
  const settings = mode === "desktop" ? desktop : mobile;
  for (const name of ["a", "b"]) {
    const result = wallLayoutMode(groups[name], width, mode);
    validate(`${label} group ${name}`, result, width, settings.gap, groups[name]);
  }
}
const allDesktop = wallLayoutMode(all, 1020, "desktop");
const allMobile = wallLayoutMode(all, 366, "mobile");
validate(`all ${all.length} desktop`, allDesktop, 1020, desktop.gap, all);
validate(`all ${all.length} mobile`, allMobile, 366, mobile.gap, all);
const autoAllDesktop = wallLayoutMode(autoAll, 1020, "desktop");
const autoAllMobile = wallLayoutMode(autoAll, 366, "mobile");

const desktopA = wallLayoutMode(groups.a, 1020, "desktop");
const desktopARepeat = wallLayoutMode(groups.a, 1020, "desktop");
check(
  "same input produces identical placements",
  JSON.stringify(desktopA) === JSON.stringify(desktopARepeat),
);
check(
  "explicit desktop layout call matches mode layout",
  JSON.stringify(wallLayout(groups.a, 1020, 12, desktop)) ===
    JSON.stringify(desktopA),
);
check(
  "explicit mobile layout call matches mode layout",
  JSON.stringify(wallLayout(groups.b, 366, 9, mobile)) ===
    JSON.stringify(wallLayoutMode(groups.b, 366, "mobile")),
);

const square = { width: 600, height: 600 };
const portrait = { width: 493, height: 720 };
const landscape = { width: 720, height: 509 };
const wide = { width: 560, height: 298 };
const tall = { width: 405, height: 720 };
const extremeTall = { width: 216, height: 720 };

function hintedItem(id, dims, hint) {
  return { id, width: dims.width, height: dims.height, hint };
}

function itemSize(item, width, mode) {
  const result = wallLayoutMode([item], width, mode);
  return result.placements[0];
}

function findAutoId(wantLarge) {
  for (let i = 0; i < 200; i += 1) {
    const id = "auto-id-" + i;
    const hash = ((wallIdHash(id) % 4) + 4) % 4;
    const large = hash !== 0;
    if (large === wantLarge) return id;
  }
  throw new Error("auto id not found");
}

function idForBucket(bucket, prefix = "bucket-id-") {
  for (let i = 0; i < 500; i += 1) {
    const id = prefix + i;
    const value = ((wallIdHash(id) % 16) + 16) % 16;
    if (value === bucket) return id;
  }
  throw new Error("bucket id not found: " + bucket);
}

for (const [label, width, mode, settings] of [
  ["desktop", 1020, "desktop", desktop],
  ["mobile", 366, "mobile", mobile],
]) {
  const sample = (hint, id, dims) => {
    const p = itemSize({ id: id || "tier-" + hint, ...dims, hint }, width, mode);
    return { w: p.w, h: p.h, area: p.w * p.h };
  };
  const listed = [
    ["auto small", sample(null, findAutoId(false), square)],
    ["xs", sample("xs", null, square)],
    ["auto large", sample(null, findAutoId(true), square)],
    ["s", sample("s", null, square)],
    ["m", sample("m", null, square)],
    ["l", sample("l", null, square)],
    ["xl", sample("xl", null, square)],
  ];
  const widths = listed.map(([, size]) => size.w);
  const areas = listed.map(([, size]) => size.area);
  check(
    `${label}: seven square sizes are strictly distinct in role order`,
    widths.every((value, index) => index === 0 || value > widths[index - 1] + 1) &&
      areas.every((value, index) => index === 0 || value > areas[index - 1]),
    Object.fromEntries(listed.map(([name, size]) => [name, +size.w.toFixed(2)])),
  );

  for (const hint of ["xs", "s", "m", "l"]) {
    for (const [aspectName, dims] of [
      ["portrait", portrait],
      ["square", square],
      ["landscape", landscape],
      ["wide", wide],
    ]) {
      const item = hintedItem("equal-" + hint, dims, hint);
      const p = itemSize(item, width, mode);
      const expected = expectedSize(settings, item, width);
      check(
        `${label} ${hint} ${aspectName}: area normalization preserves aspect and target area`,
        close(p.w, expected.w, 1e-6) &&
          close(p.h, expected.h, 1e-6) &&
          close(p.w / p.h, aspectOf(item), 1e-6) &&
          close(p.w * p.h, expected.area, expected.area * 1e-6),
        { p, expected },
      );
    }
  }
}

for (const [label, width, mode, settings] of [
  ["desktop", 1020, "desktop", desktop],
  ["mobile", 366, "mobile", mobile],
]) {
  const scale = width / settings.refWidth;
  const lowId = idForBucket(0, "low-bucket-");
  const highId = idForBucket(15, "high-bucket-");
  for (const hint of ["xs", "s", "m", "l", "xl"]) {
    const dims = label === "mobile" && hint === "xl" ? portrait : square;
    const low = itemSize(hintedItem(lowId, dims, hint), width, mode);
    const high = itemSize(hintedItem(highId, dims, hint), width, mode);
    const lowArea = settings[TIER_KEYS[hint][0]] * scale * scale;
    const highArea = settings[TIER_KEYS[hint][1]] * scale * scale;
    check(
      `${label} ${hint}: ids pick different sizes across the full tier range`,
      close(low.w * low.h, lowArea, lowArea * 1e-5) &&
        close(high.w * high.h, highArea, highArea * 1e-5) &&
        high.w / low.w > 1.1 &&
        high.h > low.h,
      {
        low: [low.w, low.h],
        high: [high.w, high.h],
        ratio: high.w / low.w,
      },
    );
  }
  const smallLow = itemSize({ id: lowId, ...portrait }, width, mode);
  const smallHigh = itemSize({ id: highId, ...portrait }, width, mode);
  const smallLowArea = settings.autoSmallMin * scale * scale;
  const smallHighArea = settings.autoSmallMax * scale * scale;
  check(
    `${label} auto small: aspect below threshold stays in auto small and varies by id`,
    close(smallLow.w * smallLow.h, smallLowArea, smallLowArea * 1e-5) &&
      close(smallHigh.w * smallHigh.h, smallHighArea, smallHighArea * 1e-5) &&
      smallHigh.w / smallLow.w > 1.1,
  );
  const largeLowId = idForBucket(1, "large-low-");
  const largeLow = itemSize({ id: largeLowId, ...square }, width, mode);
  const largeHigh = itemSize({ id: highId, ...square }, width, mode);
  const largeLowBase =
    settings.autoLargeMin +
    (settings.autoLargeMax - settings.autoLargeMin) / (settings.areaResolution - 1);
  check(
    `${label} auto large: square ids use the auto large range and vary by id`,
    close(largeLow.w * largeLow.h, largeLowBase * scale * scale, 1e-4) &&
      close(
        largeHigh.w * largeHigh.h,
        settings.autoLargeMax * scale * scale,
        1e-4,
      ) &&
      largeHigh.w / largeLow.w > 1.1,
  );
}

for (const [label, width, mode, settings] of [
  ["desktop", 1020, "desktop", desktop],
  ["mobile", 366, "mobile", mobile],
]) {
  for (const [aspectName, dims] of [
    ["portrait", portrait],
    ["square", square],
    ["landscape", landscape],
    ["wide", wide],
  ]) {
    const item = hintedItem("xl-" + aspectName, dims, "xl");
    const p = itemSize(item, width, mode);
    const expected = expectedSize(settings, item, width);
    check(
      `${label} xl ${aspectName}: target area, width clamp and aspect agree`,
      close(p.w, expected.w, 1e-6) &&
        close(p.h, expected.h, 1e-6) &&
        close(p.w / p.h, aspectOf(item), 1e-6) &&
        p.w <= width + 1e-6,
      { p, expected, width },
    );
  }
}

const desktopLandscapeXlItem = hintedItem("xl-land-desk", landscape, "xl");
const desktopLandscapeXlExpected = expectedSize(desktop, desktopLandscapeXlItem, 1020);
const desktopLandscapeXl = itemSize(desktopLandscapeXlItem, 1020, "desktop");
const mobileLandscapeXlItem = hintedItem("xl-land-mob", landscape, "xl");
const mobileLandscapeXlExpected = expectedSize(mobile, mobileLandscapeXlItem, 366);
const mobileLandscapeXl = itemSize(mobileLandscapeXlItem, 366, "mobile");
check(
  "desktop landscape xl fits unclamped at its full target area",
  close(desktopLandscapeXl.w / desktopLandscapeXl.h, aspectOf(landscape), 1e-6) &&
    desktopLandscapeXl.w < 1020 &&
    close(
      desktopLandscapeXl.w * desktopLandscapeXl.h,
      desktopLandscapeXlExpected.targetArea,
      1e-4,
    ),
  desktopLandscapeXl,
);
check(
  "mobile landscape xl width is clamped to the wall width while keeping aspect",
  close(mobileLandscapeXl.w, 366, 1e-6) &&
    close(mobileLandscapeXl.w / mobileLandscapeXl.h, aspectOf(landscape), 1e-6) &&
    mobileLandscapeXl.w * mobileLandscapeXl.h < mobileLandscapeXlExpected.targetArea,
  mobileLandscapeXl,
);

const tallCapId = idForBucket(15, "cap-id-");
const desktopTallXl = itemSize(hintedItem(tallCapId, tall, "xl"), 1020, "desktop");
const mobileTallXl = itemSize(hintedItem(tallCapId, tall, "xl"), 366, "mobile");
const mobileTallExpected = expectedSize(mobile, hintedItem(tallCapId, tall, "xl"), 366);
const desktopExtremeXl = itemSize(
  hintedItem("xl-extreme", extremeTall, "xl"),
  1020,
  "desktop",
);
const mobileExtremeXl = itemSize(
  hintedItem("xl-extreme", extremeTall, "xl"),
  366,
  "mobile",
);
check(
  "height cap scales with wall width and preserves aspect",
  close(desktopTallXl.h, desktop.heightCap, 1e-6) &&
    close(desktopTallXl.w / desktopTallXl.h, aspectOf(tall), 1e-6) &&
    close(mobileTallXl.h, mobileTallExpected.h, 1e-6) &&
    mobileTallXl.h < mobile.heightCap &&
    close(desktopExtremeXl.h, desktop.heightCap, 1e-6) &&
    close(desktopExtremeXl.w / desktopExtremeXl.h, aspectOf(extremeTall), 1e-6) &&
    close(mobileExtremeXl.h, mobile.heightCap, 1e-6) &&
    close(mobileExtremeXl.w / mobileExtremeXl.h, aspectOf(extremeTall), 1e-6),
  { desktopTallXl, mobileTallXl, desktopExtremeXl, mobileExtremeXl },
);

const wideXlDesktop = itemSize(
  hintedItem("xl-wide", { width: 900, height: 300 }, "xl"),
  1020,
  "desktop",
);
check(
  "desktop very wide xl clamps to wall width and keeps its 3:1 ratio",
  close(wideXlDesktop.w, 1020, 1e-6) &&
    close(wideXlDesktop.h, 340, 1e-6) &&
    close(wideXlDesktop.w / wideXlDesktop.h, 3, 1e-6),
  wideXlDesktop,
);

const scaledDesktop = expectedSize(desktop, hintedItem("scaled-l", landscape, "l"), 765);
const scaledDesktopPlacement = itemSize(
  hintedItem("scaled-l", landscape, "l"),
  765,
  "desktop",
);
const scaledMobile = expectedSize(mobile, hintedItem("scaled-l", landscape, "l"), 183);
const scaledMobilePlacement = itemSize(
  hintedItem("scaled-l", landscape, "l"),
  183,
  "mobile",
);
const desktopScaledTallXl = itemSize(
  hintedItem("scaled-xl-tall", extremeTall, "xl"),
  765,
  "desktop",
);
const mobileScaledTallXl = itemSize(
  hintedItem("scaled-xl-tall", extremeTall, "xl"),
  183,
  "mobile",
);
check(
  "area scales with width squared and cap scales with width",
  close(scaledDesktopPlacement.w, scaledDesktop.w, 1e-6) &&
    close(scaledDesktopPlacement.h, scaledDesktop.h, 1e-6) &&
    close(
      scaledDesktopPlacement.w * scaledDesktopPlacement.h,
      scaledDesktop.targetArea,
      1e-4,
    ) &&
    close(scaledMobilePlacement.w, scaledMobile.w, 1e-6) &&
    close(scaledMobilePlacement.h, scaledMobile.h, 1e-6) &&
    close(
      scaledMobilePlacement.w * scaledMobilePlacement.h,
      scaledMobile.targetArea,
      1e-4,
    ) &&
    close(desktopScaledTallXl.h, (6108 / 7) * (765 / 1020), 1e-6) &&
    close(mobileScaledTallXl.h, 553.5 * (183 / 366), 1e-6),
  {
    scaledDesktopPlacement,
    scaledMobilePlacement,
    desktopScaledTallXl,
    mobileScaledTallXl,
  },
);

const cappedMobileA = wallLayoutMode(groups.a, 736, "mobile");
const cappedMobileB = wallLayoutMode(groups.b, 736, "mobile");
validate("mobile 736 capped group a", cappedMobileA, 736, 9, groups.a);
validate("mobile 736 capped group b", cappedMobileB, 736, 9, groups.b);
const breakpointDesktopA = wallLayoutMode(groups.a, 737, "desktop");
const breakpointDesktopB = wallLayoutMode(groups.b, 737, "desktop");
const cappedMobileTotal = cappedMobileA.height + cappedMobileB.height + 28;
const breakpointDesktopTotal =
  breakpointDesktopA.height + breakpointDesktopB.height + 32;
check(
  "mobile max-scale cap keeps wall height continuous across the 760px breakpoint",
  mobile.maxScale === 1.2 &&
    cappedMobileTotal < 1650 &&
    breakpointDesktopTotal < 1650 &&
    Math.abs(cappedMobileTotal - breakpointDesktopTotal) <= 120,
  {
    maxScale: mobile.maxScale,
    cappedMobileTotal,
    breakpointDesktopTotal,
  },
);

for (const [label, result, width, mode, settings, items] of [
  ["desktop", autoAllDesktop, 1020, "desktop", desktop, autoAll],
  ["mobile", autoAllMobile, 366, "mobile", mobile, autoAll],
]) {
  let match = true;
  let mismatches = [];
  let smallCount = 0;
  let largeCount = 0;
  for (let i = 0; i < items.length; i += 1) {
    const expected = expectedSize(settings, items[i], width);
    const p = result.placements[i];
    const hash = ((wallIdHash(items[i].id) % 4) + 4) % 4;
    const large = aspectOf(items[i]) >= settings.autoAspect && hash !== 0;
    if (large) largeCount += 1;
    else smallCount += 1;
    if (!close(p.w, expected.w, 1e-6) || !close(p.h, expected.h, 1e-6)) {
      match = false;
      mismatches.push([items[i].id, p.w, p.h, expected.w, expected.h]);
    }
  }
  check(
    `${label}: auto items use the two auto target areas by aspect and id hash`,
    match && smallCount > 0 && largeCount > 0,
    { smallCount, largeCount, mismatches: mismatches.slice(0, 3) },
  );
}

const badHints = [
  "",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "Xl",
  "xxs",
  "xxl",
  "4",
  " m",
  "xl ",
  null,
  undefined,
];
const autoBaselineItem = { id: "unknown-fallback", width: 600, height: 600 };
for (const [label, width, mode] of [
  ["desktop", 1020, "desktop"],
  ["mobile", 366, "mobile"],
]) {
  const baseline = itemSize(autoBaselineItem, width, mode);
  const same = badHints.every((badHint) => {
    const p = itemSize({ ...autoBaselineItem, hint: badHint }, width, mode);
    return close(p.w, baseline.w, 1e-9) && close(p.h, baseline.h, 1e-9);
  });
  check(
    `${label}: unknown, empty and wrong-case hints fall back to auto`,
    same,
  );
}

const ordered = autoAll;
const reversed = ordered.slice().reverse();
const withExtra = [
  { id: "extra-one", width: 720, height: 540 },
  ...ordered,
  { id: "extra-two", width: 400, height: 720 },
];
const subset = ordered.filter((_, index) => index % 2 === 0);
for (const [label, width, mode] of [
  ["desktop", 1020, "desktop"],
  ["mobile", 366, "mobile"],
]) {
  const byId = (result) => {
    const map = {};
    for (const p of result.placements) {
      map[p.id] = [p.w, p.h];
    }
    return map;
  };
  const base = byId(wallLayoutMode(ordered, width, mode));
  const variants = [
    byId(wallLayoutMode(reversed, width, mode)),
    byId(wallLayoutMode(withExtra, width, mode)),
    byId(wallLayoutMode(subset, width, mode)),
  ];
  let stable = true;
  for (const map of variants) {
    for (const id of Object.keys(map)) {
      if (
        id in base &&
        (!close(map[id][0], base[id][0], 1e-9) ||
          !close(map[id][1], base[id][1], 1e-9))
      ) {
        stable = false;
      }
    }
  }
  const singles = ordered.every((item) => {
    const p = itemSize(item, width, mode);
    return close(p.w, base[item.id][0], 1e-9) && close(p.h, base[item.id][1], 1e-9);
  });
  check(
    `${label}: auto sizes depend on aspect and id, not order or neighbors`,
    stable && singles,
  );
}

const hintSet = [
  hintedItem("stable-xs", square, "xs"),
  hintedItem("stable-s", square, "s"),
  hintedItem("stable-m", landscape, "m"),
  hintedItem("stable-l", portrait, "l"),
  hintedItem("stable-xl", tall, "xl"),
];
for (const [label, width, mode, settings] of [
  ["desktop", 1020, "desktop", desktop],
  ["mobile", 366, "mobile", mobile],
]) {
  const reorderedItems = [
    { id: "other", width: 720, height: 540 },
    hintSet[4],
    { id: "another", width: 400, height: 560 },
    hintSet[0],
    hintSet[2],
    hintSet[1],
    hintSet[3],
  ];
  const reordered = wallLayoutMode(reorderedItems, width, mode).placements;
  const stable = hintSet.every((item) => {
    const p = reordered.find((entry) => entry.id === item.id);
    const expected = expectedSize(settings, item, width);
    return close(p.w, expected.w, 1e-6) && close(p.h, expected.h, 1e-6);
  });
  check(
    `${label}: explicit tier sizes stay stable across order and neighbors`,
    stable,
  );
}

const currentHints = [
  { ...hintedItem("a-20251003-01", { width: 493, height: 720 }, "xl"), affinity: "a-202510-set" },
  { ...hintedItem("b-20250328-01", { width: 720, height: 509 }, "l"), affinity: "boss-sheets" },
  { ...hintedItem("b-20250407-01", { width: 720, height: 509 }, "m"), affinity: "boss-sheets" },
  { ...hintedItem("b-20250120-01", { width: 720, height: 509 }, "m"), affinity: "boss-sheets" },
  hintedItem("b-20250410-01", { width: 560, height: 560 }, "l"),
];
for (const [label, width, mode, settings, expectedDims] of [
  [
    "desktop",
    1020,
    "desktop",
    desktop,
    {
      "a-20251003-01": [500.81, 731.41],
      "b-20250328-01": [543.73, 384.38],
      "b-20250407-01": [346.34, 244.84],
      "b-20250120-01": [322.66, 228.1],
      "b-20250410-01": [457.17, 457.17],
    },
  ],
  [
    "mobile",
    366,
    "mobile",
    mobile,
    {
      "a-20251003-01": [294.42, 429.99],
      "b-20250328-01": [327.02, 231.18],
      "b-20250407-01": [201.49, 142.44],
      "b-20250120-01": [191.41, 135.31],
      "b-20250410-01": [274.95, 274.95],
    },
  ],
]) {
  const result = wallLayoutMode(currentHints, width, mode);
  validate(`${label}: current hinted HTML pieces`, result, width, settings.gap, currentHints);
  let dimsMatch = true;
  for (const item of currentHints) {
    const p = result.placements.find((entry) => entry.id === item.id);
    const expected = expectedSize(settings, item, width);
    const hard = expectedDims[item.id];
    if (
      !close(p.w, expected.w, 1e-6) ||
      !close(p.h, expected.h, 1e-6) ||
      !close(p.w, hard[0], 0.03) ||
      !close(p.h, hard[1], 0.03)
    ) {
      dimsMatch = false;
    }
  }
  check(`${label}: current xl/l/m/m/l hint sizes match tuned constants`, dimsMatch);
}

function rectGap(a, b) {
  const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

function mstMaxEdge(rects) {
  const count = rects.length;
  if (count < 2) return 0;
  const used = rects.map(() => false);
  const best = rects.map((r) => rectGap(rects[0], r));
  used[0] = true;
  let maxEdge = 0;
  for (let step = 0; step < count - 1; step += 1) {
    let next = -1;
    let nextEdge = Infinity;
    for (let i = 0; i < count; i += 1) {
      if (!used[i] && best[i] < nextEdge) {
        next = i;
        nextEdge = best[i];
      }
    }
    used[next] = true;
    maxEdge = Math.max(maxEdge, nextEdge);
    for (let i = 0; i < count; i += 1) {
      if (!used[i]) {
        best[i] = Math.min(best[i], rectGap(rects[next], rects[i]));
      }
    }
  }
  return maxEdge;
}

function fillPercent(placements, width) {
  const height = Math.max(...placements.map((p) => p.y + p.h));
  const area = placements.reduce((sum, p) => sum + p.w * p.h, 0);
  return (100 * area) / (width * height);
}

const plainItems = [
  hintedItem("plain-0", square, "xs"),
  hintedItem("plain-1", landscape, "m"),
  hintedItem("plain-2", portrait, "s"),
  hintedItem("plain-3", wide, "xl"),
  hintedItem("plain-4", tall, "l"),
];
const plainOrders = wallCandidateOrders(plainItems, 1020, desktop).orders;
check(
  "five deterministic candidate orders are returned with no-affinity singletons",
  plainOrders.length === 5 &&
    plainOrders.every(
      (order) =>
        order.length === plainItems.length &&
        new Set(order).size === plainItems.length,
    ) &&
    JSON.stringify(plainOrders[3]) === JSON.stringify(plainOrders[0]) &&
    JSON.stringify(plainOrders[4]) === JSON.stringify(plainOrders[0]),
  plainOrders,
);

const candidateComputed = wallCandidateOrders(groups.b, 1020, desktop);
const candidateSizes = candidateComputed.sizes;
const candidateOrders = candidateComputed.orders;
const areaOfIndex = (i) => candidateSizes[i].w * candidateSizes[i].h;
const perimeterOfIndex = (i) => candidateSizes[i].w + candidateSizes[i].h;
const widthOfIndex = (i) => candidateSizes[i].w;
function expectedBasicOrder(valueFn) {
  return groups.b
    .map((_, i) => i)
    .sort((a, b) => valueFn(b) - valueFn(a) || a - b);
}
function affinityKeys(item) {
  return [...new Set((item.affinity || "").trim().split(/\s+/).filter(Boolean))];
}
function primaryAffinityKey(item) {
  return affinityKeys(item)[0] || "";
}
function expectedGroupedOrder(items, areaOf, sumMode) {
  const grouped = [];
  const byKey = new Map();
  items.forEach((item, index) => {
    const key = primaryAffinityKey(item);
    if (key) {
      if (!byKey.has(key)) {
        const group = { key, members: [] };
        byKey.set(key, group);
        grouped.push(group);
      }
      byKey.get(key).members.push(index);
    } else {
      grouped.push({ key: "", members: [index] });
    }
  });
  const metric = (group) =>
    sumMode
      ? group.members.reduce((sum, i) => sum + areaOf(i), 0)
      : Math.max(...group.members.map(areaOf));
  grouped.sort(
    (a, b) => metric(b) - metric(a) || a.members[0] - b.members[0],
  );
  const order = [];
  for (const group of grouped) {
    order.push(
      ...group.members
        .slice()
        .sort(
          (a, b) =>
            affinityKeys(items[b]).length - affinityKeys(items[a]).length ||
            areaOf(b) - areaOf(a) ||
            a - b,
        ),
    );
  }
  return order;
}
check(
  "candidate orders match area, perimeter, width and both affinity groupings",
  JSON.stringify(candidateOrders[0]) ===
    JSON.stringify(expectedBasicOrder(areaOfIndex)) &&
    JSON.stringify(candidateOrders[1]) ===
      JSON.stringify(expectedBasicOrder(perimeterOfIndex)) &&
      JSON.stringify(candidateOrders[2]) ===
        JSON.stringify(expectedBasicOrder(widthOfIndex)) &&
      JSON.stringify(candidateOrders[3]) ===
        JSON.stringify(expectedGroupedOrder(groups.b, areaOfIndex, false)) &&
      JSON.stringify(candidateOrders[4]) ===
        JSON.stringify(expectedGroupedOrder(groups.b, areaOfIndex, true)),
  candidateOrders,
);

const selected = wallLayoutMode(groups.b, 1020, "desktop");
const candidateLayouts = candidateOrders.map((order) =>
  wallPackCandidate(groups.b, candidateSizes, order, 1020, 12),
);
const candidateScores = candidateLayouts.map((layout) =>
  wallLayoutScore(
    groups.b,
    layout.placements,
    layout.height,
    1020,
    12,
  ),
);
const bestScore = Math.min(...candidateScores);
const firstBest = candidateScores.indexOf(bestScore);
check(
  "layout selects the lowest score with candidate-order tie breaking",
  JSON.stringify(selected) === JSON.stringify(candidateLayouts[firstBest]),
  { candidateScores, firstBest },
);

const parseCases = [
  [{}, []],
  [{ affinity: "" }, []],
  [{ affinity: "   " }, []],
  [{ affinity: "one" }, ["one"]],
  [{ affinity: "  one   two  " }, ["one", "two"]],
  [{ affinity: "one\t two\n one  " }, ["one", "two"]],
  [{ affinity: "a a b a" }, ["a", "b"]],
];
check(
  "affinity keys split on whitespace, drop empty tokens and dedupe per item",
  parseCases.every(
    ([item, expected]) =>
      JSON.stringify(wallAffinityKeys(item)) === JSON.stringify(expected),
  ),
  parseCases.map(([item]) => ({ item, keys: wallAffinityKeys(item) })),
);

const overlapItems = [
  { id: "overlap-0", affinity: "main pair" },
  { id: "overlap-1", affinity: "main" },
  { id: "overlap-2", affinity: "main pair" },
  { id: "overlap-3" },
];
const overlapGroups = wallAffinityGroups(overlapItems);
check(
  "affinity groups keep overlapping membership in first-appearance order",
  JSON.stringify(overlapGroups.map((group) => [group.key, group.members])) ===
    JSON.stringify([
      ["main", [0, 1, 2]],
      ["pair", [0, 2]],
      ["", [3]],
    ]),
  overlapGroups,
);

const pairPenaltyItems = [
  { id: "penalty-0", affinity: "main pair" },
  { id: "penalty-1", affinity: "main" },
  { id: "penalty-2", affinity: "main pair" },
];
const pairPenaltyPlacements = [
  { id: "penalty-0", x: 0, y: 0, w: 10, h: 10 },
  { id: "penalty-1", x: 10, y: 0, w: 10, h: 10 },
  { id: "penalty-2", x: 20, y: 0, w: 10, h: 10 },
];
check(
  "pair group penalty is added even when the main group is already contiguous",
  close(
    wallAffinityPenalty(pairPenaltyItems, pairPenaltyPlacements, 0),
    10,
    1e-9,
  ),
  wallAffinityPenalty(pairPenaltyItems, pairPenaltyPlacements, 0),
);

for (const [label, width, mode] of [
  ["desktop", 1020, "desktop"],
  ["mobile", 366, "mobile"],
]) {
  const settings = mode === "desktop" ? desktop : mobile;
  const computed = wallCandidateOrders(groups.a, width, settings);
  const repeat = wallCandidateOrders(groups.a, width, settings);
  const area = (i) => computed.sizes[i].w * computed.sizes[i].h;
  const validOrders =
    computed.orders.length === 5 &&
    computed.orders.every(
      (order) =>
        order.length === groups.a.length &&
        new Set(order).size === groups.a.length &&
        order.every(
          (index) => Number.isInteger(index) && index >= 0 && index < groups.a.length,
        ),
    );
  check(
    `${label}: multi-key affinity orders are deterministic and place each item once`,
    validOrders &&
      JSON.stringify(computed.orders) === JSON.stringify(repeat.orders) &&
      JSON.stringify(computed.orders[3]) ===
        JSON.stringify(expectedGroupedOrder(groups.a, area, false)) &&
      JSON.stringify(computed.orders[4]) ===
        JSON.stringify(expectedGroupedOrder(groups.a, area, true)),
    {
      groups: computed.groups,
      orders: computed.orders,
    },
  );
}
check(
  "single-member affinity behaves like a plain item",
  JSON.stringify(
    wallLayoutMode(
      [{ id: "solo", ...square, hint: "xs", affinity: "solo-set" }],
      1020,
      "desktop",
    ),
  ) ===
    JSON.stringify(
      wallLayoutMode([{ id: "solo", ...square, hint: "xs" }], 1020, "desktop"),
    ),
);

const bossIds = ["b-20250328-01", "b-20250407-01", "b-20250120-01"];
const spriteIds = ["b-20250303-01", "b-20250303-02", "b-20250224-02"];

for (const [label, width, mode, gap, expectedHeight, expectedFill, expectedA, expectedB, expectedTotal] of [
  ["desktop", 1020, "desktop", 12, 1097.5, 81.1, 1021.0, 1097.5, 2166.4],
  ["mobile", 366, "mobile", 9, 1118.3, 78.4, 1078.1, 1118.3, 2224.4],
]) {
  const settings = mode === "desktop" ? desktop : mobile;
  const resultA = wallLayoutMode(groups.a, width, mode);
  const resultB = wallLayoutMode(groups.b, width, mode);
  const boss = resultB.placements.filter((p) => bossIds.includes(p.id));
  const sprites = resultB.placements.filter((p) => spriteIds.includes(p.id));
  check(
    `${label}: boss and sprite affinities stay within one gap (MST <= gap)`,
    boss.length === 3 &&
      sprites.length === 3 &&
      mstMaxEdge(boss) <= gap + 0.01 &&
      mstMaxEdge(sprites) <= gap + 0.01 &&
      close(mstMaxEdge(boss), gap, 0.01) &&
      close(mstMaxEdge(sprites), gap, 0.01),
    { boss: mstMaxEdge(boss), sprites: mstMaxEdge(sprites), gap },
  );
  const allAById = Object.fromEntries(
    [...resultA.placements, ...resultB.placements].map((p) => [p.id, p]),
  );
  const selfAnchor = allAById["a-20251003-01"];
  const selfPortraits = [
    "a-20251003-02",
    "a-20250915-01",
    "a-20251001-01",
    "a-20251004-01",
  ].map((id) => allAById[id]);
  const portraitsTogether =
    label === "desktop"
      ? selfPortraits.every((p) => p.x + p.w <= selfAnchor.x - gap + 0.01)
      : selfPortraits.every((p) => p.y >= selfAnchor.y + selfAnchor.h + gap - 0.01);
  check(
    `${label}: xl self-portrait anchors the top center and the four small self-portraits stay together on one side`,
    close(selfAnchor.x, (width - selfAnchor.w) / 2, 1e-9) &&
      close(selfAnchor.y, 0, 1e-9) &&
      selfPortraits.every(Boolean) &&
      portraitsTogether &&
      mstMaxEdge([selfAnchor, ...selfPortraits]) <= gap + 0.1,
    { selfAnchor, selfPortraits, gap },
  );
  const clusterSets = [
    [
      "a-202510-set",
      [
        "a-20251003-01",
        "a-20251003-02",
        "a-20250915-01",
        "a-20251001-01",
        "a-20251004-01",
      ],
    ],
    [
      "a-202609-set",
      ["a-20260917-01", "a-20260606-01", "a-20260811-01", "a-20260623-01"],
    ],
    ["a-202409-set", ["a-20251125-01", "a-20240928-01", "a-20241002-01"]],
  ];
  for (const [name, ids] of clusterSets) {
    const rects = ids.map((id) => allAById[id]);
    check(
      `${label}: ${name} members form one touching cluster`,
      rects.every(Boolean) &&
        mstMaxEdge(rects) <= gap + 0.1 &&
        close(mstMaxEdge(rects), gap, 0.05),
      { mst: rects.every(Boolean) ? mstMaxEdge(rects) : null, gap },
    );
  }
  for (const [first, second] of [
    ["a-20260811-01", "a-20260623-01"],
    ["a-20240928-01", "a-20241002-01"],
  ]) {
    const distance = rectGap(allAById[first], allAById[second]);
    check(
      `${label}: pair ${first} / ${second} directly touches`,
      distance <= gap + 0.1 && close(distance, gap, 0.05),
      { distance, gap },
    );
  }
  const xsPlacement = allAById["a-20260917-01"];
  const xsExpected = expectedSize(
    settings,
    groups.a.find((item) => item.id === "a-20260917-01"),
    width,
  );
  const autoXsExpected = expectedSize(
    settings,
    { ...groups.a.find((item) => item.id === "a-20260917-01"), hint: undefined },
    width,
  );
  check(
    `${label}: a-20260917-01 renders at the xs size, smaller than auto`,
    close(xsPlacement.w, xsExpected.w, 1e-6) &&
      close(xsPlacement.h, xsExpected.h, 1e-6) &&
      close(xsPlacement.w, label === "desktop" ? 175.88 : 106.4, 0.05) &&
      xsPlacement.w < autoXsExpected.w,
    { xsPlacement, xsExpected, autoXsExpected },
  );
  const bossById = Object.fromEntries(boss.map((p) => [p.id, p]));
  const color = bossById["b-20250328-01"];
  const keyVisual = bossById["b-20250407-01"];
  const design = bossById["b-20250120-01"];
  check(
    `${label}: non-anchor candidates start at least 3*gap below the top`,
    resultA.placements
      .filter((p) => p.id !== "a-20251003-01")
      .every((p) => p.y >= 3 * gap - 1e-6) &&
      resultB.placements
        .filter((p) => p.id !== "b-20250328-01")
        .every((p) => p.y >= 3 * gap - 1e-6),
    {
      a: Math.min(
        ...resultA.placements
          .filter((p) => p.id !== "a-20251003-01")
          .map((p) => p.y),
      ),
      b: Math.min(
        ...resultB.placements
          .filter((p) => p.id !== "b-20250328-01")
          .map((p) => p.y),
      ),
    },
  );
  check(
    `${label}: affinity places the color rough beside the other boss sheets`,
    color.y + color.h <= keyVisual.y + 1e-6 &&
      color.y + color.h <= design.y + 1e-6 &&
      rectGap(color, keyVisual) <= gap + 0.01 &&
      rectGap(keyVisual, design) <= gap + 0.01,
    { color, keyVisual, design },
  );
  check(
    `${label}: free-rect layout matches the studied group heights and fill`,
    close(resultB.height, expectedHeight, 1.2) &&
      close(fillPercent(resultB.placements, width), expectedFill, 1.2) &&
      close(resultA.height, expectedA, 1.2) &&
      close(resultA.height + resultB.height + (label === "desktop" ? 48 : 28), expectedTotal, 1.5),
    {
      heightA: resultA.height,
      heightB: resultB.height,
      fillA: fillPercent(resultA.placements, width),
      fillB: fillPercent(resultB.placements, width),
    },
  );
}

const narrowDesktopA = wallLayoutMode(groups.a, 765, "desktop");
const narrowMobileA = wallLayoutMode(groups.a, 406, "mobile");
check(
  "non-reference widths still keep every affinity group within one gap",
  close(wallAffinityPenalty(groups.a, narrowDesktopA.placements, desktop.gap), 0, 0.01) &&
    close(wallAffinityPenalty(groups.a, narrowMobileA.placements, mobile.gap), 0, 0.01),
  {
    desktop765: wallAffinityPenalty(
      groups.a,
      narrowDesktopA.placements,
      desktop.gap,
    ),
    mobile406: wallAffinityPenalty(
      groups.a,
      narrowMobileA.placements,
      mobile.gap,
    ),
  },
);

check(
  "a-20260917-01 fixture carries the xs hint and set affinity",
  groups.a.find((item) => item.id === "a-20260917-01").hint === "xs" &&
    groups.a.find((item) => item.id === "a-20260917-01").affinity ===
      "a-202609-set",
);
check(
  "sprites remain auto-sized and carry the sprites affinity",
  groups.b
    .filter((item) => spriteIds.includes(item.id))
    .every((item) => item.affinity === "sprites" && !item.hint),
);

const autoByIdDesktop = new Map(
  autoAllDesktop.placements.map((p) => [p.id, p]),
);
const nonAffinityAutoStable = all
  .filter((item) => !item.affinity && !item.hint)
  .every((item) => {
    const p = allDesktop.placements.find((entry) => entry.id === item.id);
    const base = autoByIdDesktop.get(item.id);
    return close(p.w, base.w, 1e-9) && close(p.h, base.h, 1e-9);
  });
check(
  "non-affinity auto items keep the same sizes",
  nonAffinityAutoStable,
);

const orderItems = [
  hintedItem("small-first", square, "xs"),
  hintedItem("big-second", square, "xl"),
];
const orderResult = wallLayoutMode(orderItems, 1020, "desktop");
validate("area-desc placement order", orderResult, 1020, 12, orderItems);
const bigPlaced = orderResult.placements.find((p) => p.id === "big-second");
const smallPlaced = orderResult.placements.find((p) => p.id === "small-first");
check(
  "larger pieces anchor the center first while the next piece starts below the side offset",
  JSON.stringify(orderResult.placements.map((p) => p.id)) ===
    JSON.stringify(["small-first", "big-second"]) &&
    close(bigPlaced.x, (1020 - bigPlaced.w) / 2, 1e-9) &&
    close(bigPlaced.y, 0, 1e-9) &&
    close(smallPlaced.y, 36, 1e-9) &&
    close(bigPlaced.x - (smallPlaced.x + smallPlaced.w), 12, 1e-9),
  { bigPlaced, smallPlaced },
);

const tieSizes = [
  { w: 200, h: 100 },
  { w: 100, h: 50 },
];
const tieResult = wallPackCandidate(
  [{ id: "tie-anchor" }, { id: "tie-peer" }],
  tieSizes,
  [0, 1],
  1000,
  0,
);
check(
  "center-distance tie-break pulls an equal-score candidate toward the wall center",
  close(tieResult.placements[0].x, 400, 1e-9) &&
    close(tieResult.placements[0].y, 0, 1e-9) &&
    close(tieResult.placements[1].x, 300, 1e-9) &&
    close(tieResult.placements[1].y, 0, 1e-9),
  tieResult.placements,
);

const aspectOnly = wallLayoutMode([{ id: "aspect-only", aspect: 2 }], 1020, "desktop");
const aspectP = aspectOnly.placements[0];
const aspectExpected = expectedSize(desktop, { id: "aspect-only", aspect: 2 }, 1020);
check(
  "aspect-only items derive area and height from aspect",
  close(aspectP.w / aspectP.h, 2, 1e-6) &&
    close(aspectP.w, aspectExpected.w, 1e-6) &&
    close(aspectP.h, aspectExpected.h, 1e-6) &&
    close(aspectOnly.height, aspectP.h, 1e-6),
  { aspectP, aspectExpected },
);

const empty = wallLayoutMode([], 1020, "desktop");
check(
  "empty input returns no placements and zero height",
  empty.height === 0 && empty.placements.length === 0,
  empty,
);
validate("empty mobile", wallLayoutMode([], 366, "mobile"), 366, 9, []);

const singleItem = hintedItem("single", landscape, "l");
const single = wallLayoutMode([singleItem], 1020, "desktop");
validate("single item", single, 1020, 12, [singleItem]);
check(
  "single item is centered at the top and sets the group height",
  close(single.placements[0].x, (1020 - single.placements[0].w) / 2, 1e-9) &&
    single.placements[0].y === 0 &&
    single.height === single.placements[0].h,
  single,
);

const stackItems = [
  hintedItem("stack-a", { width: 900, height: 300 }, "xl"),
  hintedItem("stack-b", { width: 900, height: 300 }, "xl"),
];
const stacked = wallLayoutMode(stackItems, 100, "desktop");
validate("narrow stacked", stacked, 100, 12, stackItems);
const stackedTop = stacked.placements.find((p) => p.y === 0);
const stackedBottom = stacked.placements.find((p) => p.y > 0);
check(
  "narrow full-width pieces stack with the exact gap and total height",
  stacked.placements.every((p) => close(p.x, 0, 1e-6) && close(p.w, 100, 1e-6)) &&
    close(stackedBottom.y, stackedTop.y + stackedTop.h + 12, 1e-6) &&
    close(stacked.height, stackedBottom.y + stackedBottom.h, 1e-6),
  stacked,
);

for (const [width, gap, mode, items] of [
  [24, 9, "mobile", groups.b],
  [12, 12, "desktop", groups.b],
  [40, 0, "desktop", groups.b],
  [5, 10, "mobile", groups.b],
]) {
  const settings = mode === "desktop" ? desktop : mobile;
  const narrow =
    gap === settings.gap
      ? wallLayoutMode(items, width, mode)
      : wallLayout(items, width, gap, settings);
  validate(`narrow width ${width} gap ${gap} ${mode}`, narrow, width, gap, items);
}

const hintNarrowItems = ["xs", "s", "m", "l", "xl"].map((hint) =>
  hintedItem("narrow-" + hint, square, hint),
);
const narrowHinted = wallLayoutMode(hintNarrowItems, 120, "mobile");
validate("narrow hinted", narrowHinted, 120, 9, hintNarrowItems);

let seed = 2463534242;
function nextRandom() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const aspects = [0.2, 0.3, 0.56, 0.685, 0.8, 1, 1.2, 1.414, 1.88, 2.5];
const hintCycle = [
  null,
  "xs",
  "s",
  "m",
  "l",
  "xl",
  "XL",
  "unknown",
  "",
  "m",
];
const synthetic = [];
for (let i = 0; i < 60; i += 1) {
  const aspect = aspects[Math.floor(nextRandom() * aspects.length)];
  const width = 360 + Math.floor(nextRandom() * 720);
  const height = Math.max(1, Math.round(width / aspect));
  synthetic.push({
    id: "random-" + i,
    width,
    height,
    hint: hintCycle[i % hintCycle.length],
  });
}
for (const [label, width, mode, gap] of [
  ["desktop 1020", 1020, "desktop", 12],
  ["desktop 765", 765, "desktop", 12],
  ["mobile 366", 366, "mobile", 9],
  ["mobile 183", 183, "mobile", 9],
]) {
  const result = wallLayoutMode(synthetic, width, mode);
  validate(`${label} mixed sizes`, result, width, gap, synthetic);
  check(
    `${label} mixed sizes: repeat layout is deterministic`,
    JSON.stringify(result) === JSON.stringify(wallLayoutMode(synthetic, width, mode)),
  );
}

check(
  "id hash is stable and non-negative",
  wallIdHash("a-20251003-01") === wallIdHash("a-20251003-01") &&
    wallIdHash("a-20251003-01") >= 0 &&
    wallIdHash("a-20251003-01") < 997,
);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
