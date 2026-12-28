const fs = require("fs");
const path = require("path");
const vm = require("vm");

const bootSource = fs.readFileSync(
  path.join(__dirname, "..", "public", "boot.js"),
  "utf8",
);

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

function close(a, b, tolerance = 1e-9) {
  return Math.abs(a - b) <= tolerance;
}

function loadBoot(env) {
  const sandbox = vm.createContext(env.context);
  vm.runInContext(bootSource, sandbox);
  return sandbox;
}

function createMediaEnv(options = {}) {
  const {
    reduced = false,
    mediaTop = 100,
    missing = null,
    queryMode = "modern",
    queryResult = "ok",
  } = options;
  let now = 0;
  let nextTimer = 1;
  const timers = new Map();
  const timerLog = [];

  function setTimer(fn, delay) {
    const id = nextTimer++;
    timers.set(id, { fn, time: now + delay });
    timerLog.push({ type: "set", id, delay });
    return id;
  }
  function clearTimer(id) {
    timers.delete(id);
    timerLog.push({ type: "clear", id });
  }
  function advance(ms) {
    const target = now + ms;
    for (;;) {
      let next = null;
      for (const [id, timer] of timers) {
        if (
          timer.time <= target &&
          (!next ||
            timer.time < next.timer.time ||
            (timer.time === next.timer.time && id < next.id))
        ) {
          next = { id, timer };
        }
      }
      if (!next) break;
      now = next.timer.time;
      timers.delete(next.id);
      next.timer.fn();
    }
    now = target;
  }

  const rootClasses = new Set();
  const root = {
    classList: {
      add(name) {
        rootClasses.add(name);
      },
      remove(name) {
        rootClasses.delete(name);
      },
      contains(name) {
        return rootClasses.has(name);
      },
      toggle(name, force) {
        const on = force === undefined ? !rootClasses.has(name) : !!force;
        if (on) rootClasses.add(name);
        else rootClasses.delete(name);
        return on;
      },
    },
  };
  if (missing === "root-class-list") delete root.classList;

  const cursorClasses = new Set();
  const cursor = {
    classList: {
      add(name) {
        cursorClasses.add(name);
      },
      remove(name) {
        cursorClasses.delete(name);
      },
      contains(name) {
        return cursorClasses.has(name);
      },
    },
  };
  const text = { textContent: "" };
  const media = {
    top: mediaTop,
    getBoundingClientRect() {
      return { top: media.top };
    },
  };
  if (missing === "media-rect") delete media.getBoundingClientRect;

  const elements = {
    media,
    "media-look-text": text,
    "media-look-cursor": cursor,
  };
  if (missing && Object.prototype.hasOwnProperty.call(elements, missing)) {
    delete elements[missing];
  }

  const listeners = {};
  const queryListeners = [];
  const query = { matches: reduced };
  if (queryMode === "modern") {
    query.addEventListener = (type, fn) => {
      if (type === "change") queryListeners.push(fn);
    };
  } else if (queryMode === "add-listener") {
    query.addListener = (fn) => queryListeners.push(fn);
  }

  const win = {
    matchMedia() {
      if (queryResult === "null") return null;
      if (queryResult === "bad-matches") {
        return {
          matches: "yes",
          addEventListener() {
            throw new Error("must not register");
          },
        };
      }
      return query;
    },
    addEventListener(type, fn, opts) {
      (listeners[type] || (listeners[type] = [])).push({ fn, opts });
    },
    setTimeout: setTimer,
    clearTimeout: clearTimer,
  };
  if (missing === "match-media") delete win.matchMedia;
  if (missing === "add-event-listener") delete win.addEventListener;

  const document = {
    documentElement: root,
    querySelectorAll() {
      return [];
    },
    getElementById(id) {
      return Object.prototype.hasOwnProperty.call(elements, id)
        ? elements[id]
        : null;
    },
  };
  const context = {
    document,
    performance: { now: () => now },
    Math,
    Number,
    console,
  };
  if (missing !== "window") context.window = win;

  return {
    context,
    root,
    rootClasses,
    cursorClasses,
    text,
    media,
    query,
    queryListeners,
    listeners,
    timers,
    timerLog,
    advance,
    get now() {
      return now;
    },
    setMediaTop(top) {
      media.top = top;
    },
    fire(type) {
      for (const entry of listeners[type] || []) entry.fn({ type });
    },
    fireQuery() {
      for (const fn of queryListeners) fn();
    },
    due() {
      return [...timers.values()]
        .map((timer) => timer.time - now)
        .sort((a, b) => a - b);
    },
  };
}

function createWheelEnv(options = {}) {
  const {
    reduced = false,
    now = 0,
    scrollHeight = 2000,
    innerHeight = 500,
    scrollX = 0,
    scrollY = 0,
    queryMode = "modern",
    queryResult = "ok",
    missing = null,
    throwOnObjectScroll = false,
  } = options;
  let clock = now;
  const listeners = {};
  const queryListeners = [];
  const query = { matches: reduced };
  if (queryMode === "modern") {
    query.addEventListener = (type, fn) => {
      if (type === "change") queryListeners.push(fn);
    };
  } else if (queryMode === "add-listener") {
    query.addListener = (fn) => queryListeners.push(fn);
  }

  const rafQueue = new Map();
  const rafRequests = [];
  let nextFrame = 1;
  const cancelled = [];
  const scrollCalls = [];
  const scrollAttempts = [];
  const win = {
    innerHeight,
    innerWidth: 1440,
    scrollX,
    scrollY,
    matchMedia() {
      if (queryResult === "null") return null;
      if (queryResult === "bad-matches") {
        return {
          matches: 1,
          addEventListener() {
            throw new Error("must not register");
          },
        };
      }
      return query;
    },
    addEventListener(type, fn, opts) {
      (listeners[type] || (listeners[type] = [])).push({ fn, opts });
    },
    requestAnimationFrame(cb) {
      const id = nextFrame++;
      rafQueue.set(id, cb);
      rafRequests.push(id);
      return id;
    },
    cancelAnimationFrame(id) {
      cancelled.push(id);
      rafQueue.delete(id);
    },
    scrollTo(...args) {
      scrollAttempts.push(args);
      if (typeof args[0] === "object") {
        if (throwOnObjectScroll) throw new Error("instant scroll failed");
        scrollCalls.push(args[0]);
        win.scrollX = args[0].left;
        win.scrollY = args[0].top;
      } else {
        const call = { top: args[1], left: args[0] };
        scrollCalls.push(call);
        win.scrollX = call.left;
        win.scrollY = call.top;
      }
    },
  };
  if (missing === "request-animation-frame") delete win.requestAnimationFrame;
  if (missing === "match-media") delete win.matchMedia;
  if (missing === "add-event-listener") delete win.addEventListener;

  const rootStyle = { scrollBehavior: "" };
  const document = {
    documentElement: { scrollHeight, style: rootStyle },
    querySelectorAll() {
      return [];
    },
    getElementById() {
      return null;
    },
  };
  const context = {
    document,
    performance: { now: () => clock },
    Math,
    Number,
    console,
  };
  if (missing !== "window") context.window = win;

  return {
    context,
    win,
    query,
    queryListeners,
    listeners,
    rafRequests,
    cancelled,
    scrollCalls,
    scrollAttempts,
    style: rootStyle,
    setClock(value) {
      clock = value;
    },
    pending() {
      return rafQueue.size;
    },
    runNextFrame(timestamp) {
      if (rafQueue.size === 0) return false;
      const [id, cb] = rafQueue.entries().next().value;
      rafQueue.delete(id);
      clock = timestamp;
      cb(timestamp);
      return true;
    },
    fire(type, event = {}) {
      const ev = {
        deltaY: 0,
        deltaX: 0,
        deltaMode: 0,
        ctrlKey: false,
        prevented: false,
        preventDefault() {
          this.prevented = true;
        },
        ...event,
      };
      for (const entry of listeners[type] || []) entry.fn(ev);
      return ev;
    },
    fireQuery() {
      for (const fn of queryListeners) fn();
    },
  };
}

function expectedTick(previous, target, dt) {
  const clamped = Math.min(0.05, Math.max(0.008, dt));
  const k = 1 - Math.exp(-clamped / 0.12);
  let current = previous + (target - previous) * k;
  if (Math.abs(target - current) < 0.35) current = target;
  return current;
}

// Media look typing and media-active behavior.
{
  const env = createMediaEnv();
  loadBoot(env);
  check(
    "media setup marks media-ready and initially leaves typing off",
    env.rootClasses.has("media-ready") &&
      !env.rootClasses.has("media-active") &&
      env.text.textContent === "" &&
      !env.cursorClasses.has("is-typing") &&
      env.due().length === 0,
  );
  check(
    "media setup registers scroll, resize and query listeners",
    env.listeners.scroll.length === 1 &&
      env.listeners.scroll[0].opts &&
      env.listeners.scroll[0].opts.passive === true &&
      env.listeners.resize.length === 1 &&
      env.queryListeners.length === 1,
  );

  env.setMediaTop(0.75);
  env.fire("scroll");
  check(
    "media at the 0.75 threshold activates and schedules the Look. timing",
    env.rootClasses.has("media-active") &&
      env.text.textContent === "" &&
      env.cursorClasses.has("is-typing") &&
      JSON.stringify(env.due()) === JSON.stringify([130, 190, 250, 310, 370, 500]),
    env.due(),
  );

  const sequence = [""];
  env.advance(129);
  const beforeLead = env.text.textContent;
  env.advance(1);
  sequence.push(env.text.textContent);
  check(
    "media typing waits for the first lead interval",
    beforeLead === "" &&
      sequence.join("|") === "|L" &&
      env.now === 130 &&
      env.text.textContent === "L",
    { beforeLead, sequence, now: env.now, text: env.text.textContent },
  );
  check(
    "media typing reschedules the cursor blink after each character",
    JSON.stringify(env.due()) === JSON.stringify([60, 120, 180, 240, 500]),
    env.due(),
  );
  env.advance(60);
  sequence.push(env.text.textContent);
  env.advance(60);
  sequence.push(env.text.textContent);
  env.advance(60);
  sequence.push(env.text.textContent);
  env.advance(60);
  sequence.push(env.text.textContent);
  check(
    "media typing reveals Look. one character at each interval",
    sequence.join("|") === "|L|Lo|Loo|Look|Look." &&
      env.now === 370 &&
      env.cursorClasses.has("is-typing"),
    { sequence, now: env.now },
  );
  check(
    "media typing only leaves the final blink timer after the last character",
    JSON.stringify(env.due()) === JSON.stringify([500]),
    env.due(),
  );
  env.advance(499);
  const typingBeforeBlink = env.cursorClasses.has("is-typing");
  env.advance(1);
  check(
    "media typing removes is-typing after the final blink delay",
    typingBeforeBlink && !env.cursorClasses.has("is-typing") && env.due().length === 0,
    { typingBeforeBlink, typing: env.cursorClasses.has("is-typing"), due: env.due() },
  );

  env.fire("scroll");
  check(
    "media sync ignores scroll events while the active state is unchanged",
    env.rootClasses.has("media-active") &&
      env.text.textContent === "Look." &&
      env.due().length === 0,
  );

  env.setMediaTop(0.76);
  env.fire("scroll");
  check(
    "media leaving the threshold removes media-active and resets the text",
    !env.rootClasses.has("media-active") &&
      env.text.textContent === "" &&
      !env.cursorClasses.has("is-typing") &&
      env.due().length === 0,
  );

  env.setMediaTop(0);
  env.fire("resize");
  check(
    "media resize listener activates and restarts typing from scratch",
    env.rootClasses.has("media-active") &&
      env.text.textContent === "" &&
      env.cursorClasses.has("is-typing") &&
      JSON.stringify(env.due()) === JSON.stringify([130, 190, 250, 310, 370, 500]),
    env.due(),
  );
  env.advance(130);
  env.setMediaTop(10);
  env.fire("scroll");
  env.advance(1000);
  check(
    "media leaving mid-typing clears timers and text",
    !env.rootClasses.has("media-active") &&
      env.text.textContent === "" &&
      !env.cursorClasses.has("is-typing") &&
      env.due().length === 0,
  );
  env.setMediaTop(0);
  env.fire("scroll");
  env.advance(370);
  check(
    "media re-entry retypes the full word",
    env.rootClasses.has("media-active") && env.text.textContent === "Look.",
  );
}

{
  const env = createMediaEnv({ reduced: true, mediaTop: 0 });
  loadBoot(env);
  check(
    "reduced motion shows static Look. and keeps media-active off",
    env.rootClasses.has("media-ready") &&
      !env.rootClasses.has("media-active") &&
      env.text.textContent === "Look." &&
      !env.cursorClasses.has("is-typing") &&
      env.due().length === 0,
  );
  env.fire("scroll");
  env.fire("resize");
  check(
    "reduced motion keeps media static on scroll and resize",
    !env.rootClasses.has("media-active") &&
      env.text.textContent === "Look." &&
      env.due().length === 0,
  );
  env.setMediaTop(0);
  env.query.matches = false;
  env.fireQuery();
  check(
    "leaving reduced motion resumes media typing",
    env.rootClasses.has("media-active") &&
      env.text.textContent === "" &&
      env.cursorClasses.has("is-typing") &&
      JSON.stringify(env.due()) === JSON.stringify([130, 190, 250, 310, 370, 500]),
    env.due(),
  );
  env.advance(130);
  env.query.matches = true;
  env.fireQuery();
  check(
    "entering reduced motion stops typing and restores static Look.",
    !env.rootClasses.has("media-active") &&
      env.text.textContent === "Look." &&
      !env.cursorClasses.has("is-typing") &&
      env.due().length === 0,
  );
}

{
  const env = createMediaEnv({ queryMode: "add-listener", reduced: true, mediaTop: 0 });
  loadBoot(env);
  env.query.matches = false;
  env.fireQuery();
  check(
    "media uses the query addListener fallback",
    env.queryListeners.length === 1 &&
      env.rootClasses.has("media-active") &&
      env.text.textContent === "" &&
      env.cursorClasses.has("is-typing"),
  );
}

for (const variant of [
  "media",
  "media-rect",
  "media-look-text",
  "media-look-cursor",
  "root-class-list",
  "match-media",
  "add-event-listener",
  "window",
]) {
  const env = createMediaEnv({ missing: variant });
  try {
    loadBoot(env);
    check(
      "media setup guard ignores missing " + variant,
      !env.rootClasses.has("media-ready") &&
        !env.rootClasses.has("media-active") &&
        (env.listeners.scroll || []).length === 0 &&
        env.queryListeners.length === 0 &&
        env.timerLog.length === 0,
    );
  } catch (error) {
    check("media setup guard ignores missing " + variant, false, String(error));
  }
}
for (const queryResult of ["null", "bad-matches"]) {
  const env = createMediaEnv({ queryResult });
  try {
    loadBoot(env);
    check(
      "media setup guard ignores query result " + queryResult,
      !env.rootClasses.has("media-ready") &&
        (env.listeners.scroll || []).length === 0 &&
        env.queryListeners.length === 0,
    );
  } catch (error) {
    check("media setup guard ignores query result " + queryResult, false, String(error));
  }
}

// Wheel smooth scrolling, cancellation and reduced motion.
{
  const env = createWheelEnv({ now: 1000, scrollY: 200, scrollX: 30 });
  loadBoot(env);
  check(
    "wheel setup registers listeners and passive/capture options",
    env.listeners.wheel.length === 1 &&
      env.listeners.wheel[0].opts.passive === false &&
      env.listeners.keydown.length === 1 &&
      env.listeners.keydown[0].opts.passive === true &&
      env.listeners.pointerdown.length === 1 &&
      env.listeners.pointerdown[0].opts.passive === true &&
      env.listeners.pointerdown[0].opts.capture === true &&
      env.listeners.touchstart.length === 1 &&
      env.listeners.touchstart[0].opts.passive === true &&
      env.listeners.touchstart[0].opts.capture === true &&
      env.listeners.resize.length === 1 &&
      env.queryListeners.length === 1,
  );
  check(
    "wheel setup does not scroll before a wheel event",
    env.scrollCalls.length === 0 &&
      env.scrollAttempts.length === 0 &&
      env.pending() === 0 &&
      env.style.scrollBehavior === "",
  );
  const event = env.fire("wheel", { deltaY: 100 });
  check(
    "wheel event prevents default and schedules a frame with auto behavior",
    event.prevented === true &&
      env.pending() === 1 &&
      env.style.scrollBehavior === "auto" &&
      env.scrollCalls.length === 0 &&
      env.rafRequests.length === 1,
    { prevented: event.prevented, pending: env.pending(), style: env.style.scrollBehavior },
  );

  env.runNextFrame(1016);
  const k16 = 1 - Math.exp(-0.016 / 0.12);
  const expectedFirst = 200 + (300 - 200) * k16;
  check(
    "wheel first frame eases toward the target and writes instantly",
    env.scrollCalls.length === 1 &&
      close(env.scrollCalls[0].top, expectedFirst) &&
      env.scrollCalls[0].left === 30 &&
      env.scrollCalls[0].behavior === "instant" &&
      close(env.win.scrollY, expectedFirst) &&
      env.pending() === 1 &&
      env.style.scrollBehavior === "auto",
    { calls: env.scrollCalls, expectedFirst },
  );

  env.runNextFrame(1032);
  const expectedSecond = expectedFirst + (300 - expectedFirst) * k16;
  check(
    "wheel second frame continues easing from the previous position",
    env.scrollCalls.length === 2 &&
      close(env.scrollCalls[1].top, expectedSecond) &&
      env.scrollCalls[1].top > env.scrollCalls[0].top &&
      env.scrollCalls[1].top <= 300 &&
      env.scrollCalls[1].left === 30,
    { calls: env.scrollCalls, expectedSecond },
  );

  let timestamp = 1082;
  let previous = expectedSecond;
  let frames = 0;
  while (env.pending() === 1 && frames < 100) {
    env.runNextFrame(timestamp);
    const expected = expectedTick(previous, 300, 0.05);
    const actual = env.scrollCalls[env.scrollCalls.length - 1].top;
    if (!close(actual, expected) || actual < previous || actual > 300) {
      check("wheel frame matches the easing formula", false, { actual, expected, previous });
      break;
    }
    previous = expected;
    timestamp += 50;
    frames += 1;
  }
  check(
    "wheel settles on the target and clears auto scroll behavior",
    frames > 0 &&
      env.pending() === 0 &&
      env.style.scrollBehavior === "" &&
      env.scrollCalls[env.scrollCalls.length - 1].top === 300 &&
      env.win.scrollY === 300,
    {
      frames,
      pending: env.pending(),
      behavior: env.style.scrollBehavior,
      last: env.scrollCalls[env.scrollCalls.length - 1],
    },
  );
  const callsAfterSettle = env.scrollCalls.length;
  env.runNextFrame(timestamp + 16);
  check(
    "wheel schedules no frames after settling",
    env.scrollCalls.length === callsAfterSettle && env.pending() === 0,
  );

  // Accumulate before a frame and start only once.
  env.setClock(2000);
  const requestsBefore = env.rafRequests.length;
  const firstWheel = env.fire("wheel", { deltaY: 40 });
  const secondWheel = env.fire("wheel", { deltaY: 60 });
  check(
    "wheel events accumulate the target without extra frames",
    firstWheel.prevented &&
      secondWheel.prevented &&
      env.pending() === 1 &&
      env.rafRequests.length === requestsBefore + 1,
    {
      pending: env.pending(),
      newRequests: env.rafRequests.length - requestsBefore,
    },
  );
  env.runNextFrame(2016);
  const expectedAccumulated = 300 + (400 - 300) * k16;
  check(
    "wheel accumulated target is applied by the next frame",
    close(env.scrollCalls[env.scrollCalls.length - 1].top, expectedAccumulated),
    { actual: env.scrollCalls[env.scrollCalls.length - 1].top, expectedAccumulated },
  );
  const activeFrame = env.rafRequests[env.rafRequests.length - 1];
  env.closed = false;
  env.fire("keydown");
  check(
    "wheel keydown cancels the active frame and clears scroll behavior",
    env.pending() === 0 &&
      env.cancelled[env.cancelled.length - 1] === activeFrame &&
      env.style.scrollBehavior === "" &&
      close(env.win.scrollY, expectedAccumulated),
    { pending: env.pending(), cancelled: env.cancelled, style: env.style.scrollBehavior },
  );
  const callsAfterCancel = env.scrollCalls.length;
  env.runNextFrame(2032);
  check(
    "wheel cancelled frame does not write again",
    env.scrollCalls.length === callsAfterCancel,
  );

  // New gesture starts from the current scroll position after cancel.
  env.setClock(3000);
  env.fire("wheel", { deltaY: -50 });
  env.runNextFrame(3016);
  const expectedAfterCancel = expectedAccumulated + (-50) * k16;
  check(
    "wheel after cancel restarts from the current position",
    close(env.scrollCalls[env.scrollCalls.length - 1].top, expectedAfterCancel),
    { actual: env.scrollCalls[env.scrollCalls.length - 1].top, expectedAfterCancel },
  );
}

{
  const env = createWheelEnv({ now: 0, scrollY: 0 });
  loadBoot(env);
  const cases = [
    ["ctrl click", { deltaY: 100, ctrlKey: true }, false],
    ["horizontal gesture", { deltaY: 10, deltaX: 10 }, false],
    ["horizontal gesture larger x", { deltaY: -10, deltaX: 11 }, false],
    ["zero delta", { deltaY: 0, deltaX: 0 }, false],
  ];
  let allIgnored = true;
  for (const [label, event, expected] of cases) {
    const result = env.fire("wheel", event);
    if (result.prevented !== expected || env.pending() !== 0) allIgnored = false;
  }
  check(
    "wheel ignores ctrl, horizontal and zero delta events",
    allIgnored && env.pending() === 0 && env.style.scrollBehavior === "",
  );
  env.query.matches = true;
  const reducedResult = env.fire("wheel", { deltaY: 100 });
  env.query.matches = false;
  check(
    "wheel ignores events under reduced motion and leaves native scroll",
    reducedResult.prevented === false &&
      env.pending() === 0 &&
      env.style.scrollBehavior === "" &&
      env.scrollCalls.length === 0,
  );
}

{
  const env = createWheelEnv({ now: 0, scrollY: 0, innerHeight: 500, scrollHeight: 3000 });
  loadBoot(env);
  const settle = (timestamp) => {
    let t = timestamp;
    let guard = 0;
    while (env.pending() > 0 && guard < 100) {
      env.runNextFrame(t);
      t += 50;
      guard += 1;
    }
    return t;
  };
  env.fire("wheel", { deltaY: 3, deltaMode: 1 });
  let next = settle(16);
  check(
    "wheel line mode uses 32 pixels per line",
    env.win.scrollY === 96 && env.scrollCalls[env.scrollCalls.length - 1].top === 96,
    env.win.scrollY,
  );
  env.setClock(next);
  env.fire("wheel", { deltaY: 2, deltaMode: 2 });
  next = settle(next + 16);
  check(
    "wheel page mode uses the viewport height per page",
    env.win.scrollY === 1096,
    env.win.scrollY,
  );
  env.setClock(next);
  env.fire("wheel", { deltaY: 10, deltaMode: 2 });
  next = settle(next + 16);
  check(
    "wheel target clamps to the maximum scroll",
    env.win.scrollY === 2500 && env.scrollCalls[env.scrollCalls.length - 1].top === 2500,
    env.win.scrollY,
  );
  env.setClock(next);
  env.fire("wheel", { deltaY: -300 });
  next = settle(next + 16);
  check(
    "wheel negative delta scrolls back without going below zero",
    env.win.scrollY === 2200,
    env.win.scrollY,
  );
}

{
  const env = createWheelEnv({ now: 0, scrollY: 0, innerHeight: 0, scrollHeight: 2000 });
  loadBoot(env);
  env.fire("wheel", { deltaY: 1, deltaMode: 2 });
  let t = 16;
  let guard = 0;
  while (env.pending() > 0 && guard < 100) {
    env.runNextFrame(t);
    t += 50;
    guard += 1;
  }
  check(
    "wheel page mode falls back to one pixel when viewport height is missing",
    env.win.scrollY === 1,
    env.win.scrollY,
  );
}

for (const type of ["keydown", "pointerdown", "touchstart", "resize", "query"]) {
  const env = createWheelEnv({ now: 0, scrollY: 0 });
  loadBoot(env);
  env.fire("wheel", { deltaY: 500 });
  env.runNextFrame(16);
  const frameId = env.rafRequests[env.rafRequests.length - 1];
  const before = env.scrollCalls.length;
  if (type === "query") {
    env.query.matches = true;
    env.fireQuery();
  } else {
    env.fire(type);
  }
  check(
    "wheel " + type + " cancels the animation and stops writing",
    env.pending() === 0 &&
      env.cancelled[env.cancelled.length - 1] === frameId &&
      env.style.scrollBehavior === "" &&
      env.scrollCalls.length === before,
    { pending: env.pending(), cancelled: env.cancelled, behavior: env.style.scrollBehavior },
  );
  env.runNextFrame(32);
  check(
    "wheel " + type + " cancel does not resume without a new wheel event",
    env.scrollCalls.length === before,
  );
}

{
  const env = createWheelEnv({ now: 0, scrollY: 0, throwOnObjectScroll: true });
  loadBoot(env);
  env.fire("wheel", { deltaY: 100 });
  env.runNextFrame(16);
  const objectAttempt = env.scrollAttempts[0];
  const fallbackAttempt = env.scrollAttempts[1];
  const expected = 100 * (1 - Math.exp(-0.016 / 0.12));
  check(
    "wheel write falls back to positional scrollTo when options form throws",
    env.scrollAttempts.length >= 2 &&
      typeof objectAttempt[0] === "object" &&
      fallbackAttempt[0] === 0 &&
      close(fallbackAttempt[1], expected) &&
      env.scrollCalls.length === 1 &&
      close(env.win.scrollY, expected) &&
      env.pending() === 1,
    { attempts: env.scrollAttempts, expected },
  );
}

{
  const env = createWheelEnv({ reduced: true, now: 0, scrollY: 0 });
  loadBoot(env);
  const event = env.fire("wheel", { deltaY: 100 });
  check(
    "wheel listener is registered but reduced motion does not hijack native scroll",
    env.listeners.wheel.length === 1 &&
      event.prevented === false &&
      env.pending() === 0 &&
      env.style.scrollBehavior === "" &&
      env.scrollCalls.length === 0,
  );
  env.query.matches = false;
  env.fire("wheel", { deltaY: 100 });
  check(
    "wheel leaving reduced motion resumes smooth scrolling",
    env.pending() === 1 && env.style.scrollBehavior === "auto",
  );
  env.query.matches = true;
  env.fireQuery();
  check(
    "wheel entering reduced motion cancels an active animation",
    env.pending() === 0 && env.style.scrollBehavior === "",
  );
}

{
  const env = createWheelEnv({ queryMode: "add-listener", now: 0, scrollY: 0 });
  loadBoot(env);
  env.fire("wheel", { deltaY: 100 });
  env.query.matches = true;
  env.fireQuery();
  check(
    "wheel uses the query addListener fallback to cancel",
    env.queryListeners.length === 1 &&
      env.pending() === 0 &&
      env.style.scrollBehavior === "" &&
      env.cancelled.length === 1,
  );
}

for (const variant of [
  "request-animation-frame",
  "match-media",
  "add-event-listener",
  "window",
]) {
  const env = createWheelEnv({ missing: variant });
  try {
    loadBoot(env);
    check(
      "wheel setup guard ignores missing " + variant,
      Object.keys(env.listeners).length === 0 &&
        env.queryListeners.length === 0 &&
        env.pending() === 0 &&
        env.style.scrollBehavior === "",
    );
  } catch (error) {
    check("wheel setup guard ignores missing " + variant, false, String(error));
  }
}
for (const queryResult of ["null", "bad-matches"]) {
  const env = createWheelEnv({ queryResult });
  try {
    loadBoot(env);
    check(
      "wheel setup guard ignores query result " + queryResult,
      Object.keys(env.listeners).length === 0 &&
        env.queryListeners.length === 0 &&
        env.pending() === 0,
    );
  } catch (error) {
    check("wheel setup guard ignores query result " + queryResult, false, String(error));
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log("\nall checks passed");
}
