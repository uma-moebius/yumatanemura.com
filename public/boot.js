if (typeof start === "function") {
  start("progress-element", "scene-spacer");
}

const items = document.querySelectorAll("[data-page]");
const about = document.getElementById("about");
const aboutStage = document.getElementById("about-stage");
const aboutObserverTarget = aboutStage || about;

function mark(page) {
  for (const item of items) {
    const current = item.dataset.page === page;
    item.classList.toggle("index__item--current", current);
    item.classList.toggle("index__item--next", !current);
  }
}

if (aboutObserverTarget && typeof IntersectionObserver === "function") {
  new IntersectionObserver(
    ([entry]) => mark(entry.isIntersecting ? "about" : "home"),
    { rootMargin: "-50% 0px -50% 0px" },
  ).observe(aboutObserverTarget);
}

function setupAboutCover() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (
    typeof window.matchMedia !== "function" ||
    typeof window.addEventListener !== "function"
  ) {
    return;
  }
  const root = document.documentElement;
  const stage = document.getElementById("about-stage");
  const cover = document.getElementById("about-cover");
  if (
    !root ||
    !root.classList ||
    !stage ||
    typeof stage.getBoundingClientRect !== "function" ||
    !cover ||
    typeof cover.getContext !== "function"
  ) {
    return;
  }
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!query || typeof query.matches !== "boolean") return;

  const ABOUT_PIN = 0.6;
  const ABOUT_EXIT = 0.45;
  const ABOUT_BAND = 0.26;
  const ABOUT_SHRINK_STEPS = 5;
  const ABOUT_BLOB_WEIGHT = 0.12;
  const ABOUT_HASH_WEIGHT = 0.07;

  const vertexSource =
    "attribute vec2 aPosition; void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }";
  const fragmentSource =
    "precision highp float;" +
    "uniform vec2 uResolution;" +
    "uniform float uPitch;" +
    "uniform float uProgress;" +
    "uniform float uPopSteps;" +
    "uniform float uPopGroup;" +
    "uniform float uPopJitter;" +
    "uniform float uPopBlob;" +
    "uniform float uPopNoiseScale;" +
    "uniform float uBand;" +
    "uniform float uShrinkSteps;" +
    "uniform float uExit;" +
    "float popHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }" +
    "float popNoise(vec2 p) {" +
    "  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);" +
    "  return mix(mix(popHash(i), popHash(i + vec2(1.0, 0.0)), u.x)," +
    "             mix(popHash(i + vec2(0.0, 1.0)), popHash(i + vec2(1.0, 1.0)), u.x), u.y);" +
    "}" +
    "float radiusCurve(float darkness) {" +
    "  float d = clamp(darkness, 0.0, 1.0);" +
    "  float coefficient = d < 0.70 ? 0.5 : mix(0.5, 0.71, smoothstep(0.70, 1.0, d));" +
    "  return coefficient * sqrt(d);" +
    "}" +
    "void main() {" +
    "  float angle = radians(45.0);" +
    "  float c = cos(angle); float s = sin(angle);" +
    "  vec2 pixel = floor(gl_FragCoord.xy) + 0.5;" +
    "  vec2 offset = pixel - uResolution * 0.5;" +
    "  vec2 q = vec2(c * offset.x + s * offset.y, -s * offset.x + c * offset.y) / uPitch;" +
    "  vec2 cell = floor(q);" +
    "  float group = max(uPopGroup, 1.0);" +
    "  vec2 groupId = floor(cell / group);" +
    "  vec2 groupCenterQ = (groupId + 0.5) * group;" +
    "  vec2 groupCenter = uResolution * 0.5 + uPitch * vec2(c * groupCenterQ.x - s * groupCenterQ.y, s * groupCenterQ.x + c * groupCenterQ.y);" +
    "  float vertical = clamp(groupCenter.y / uResolution.y, 0.0, 1.0);" +
    "  float order = mix(vertical, 1.0 - vertical, uExit);" +
    "  float blob = popNoise(groupCenterQ * uPopNoiseScale + vec2(7.3, 4.1));" +
    "  float h = popHash(groupId + vec2(17.0, 31.0));" +
    "  float envelope = 4.0 * order * (1.0 - order);" +
    "  float rank = clamp(order + envelope * ((blob * 2.0 - 1.0) * uPopBlob + (h * 2.0 - 1.0) * uPopJitter), 0.0, 1.0);" +
    "  float stepped = (floor(rank * uPopSteps) + 1.0) / uPopSteps;" +
    "  float cutoff = (stepped + uBand) / (1.0 + uBand);" +
    "  float progress = mix(uProgress, 1.0 - uProgress, uExit);" +
    "  float alive = 1.0 - step(cutoff, progress);" +
    "  float edge = clamp((cutoff - progress) * (1.0 + uBand) / uBand, 0.0, 1.0);" +
    "  float edgeStep = floor(edge * uShrinkSteps) / uShrinkSteps;" +
    "  vec2 centerQ = cell + 0.5;" +
    "  vec2 center = uResolution * 0.5 + uPitch * vec2(c * centerQ.x - s * centerQ.y, s * centerQ.x + c * centerQ.y);" +

    "  float radius = radiusCurve(edgeStep) * uPitch;" +
    "  float dotMask = step(length(pixel - center), radius);" +
    "  float alpha = dotMask * alive;" +
    "  gl_FragColor = vec4(vec3(1.0) * alpha, alpha);" +
    "}";

  let gl = null;
  let program = null;
  let locations = null;
  let lastKey = "";
  let failed = false;

  function compile(type, source) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function init() {
    if (program) return true;
    if (failed) return false;
    try {
      const context = cover.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
      });
      if (!context) {
        failed = true;
        return false;
      }
      gl = context;
      const vertex = compile(gl.VERTEX_SHADER, vertexSource);
      const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
      if (!vertex || !fragment) {
        failed = true;
        return false;
      }
      const prog = gl.createProgram();
      if (!prog) {
        failed = true;
        return false;
      }
      gl.attachShader(prog, vertex);
      gl.attachShader(prog, fragment);
      gl.linkProgram(prog);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        failed = true;
        return false;
      }
      program = prog;
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      const position = gl.getAttribLocation(program, "aPosition");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      locations = {
        resolution: gl.getUniformLocation(program, "uResolution"),
        pitch: gl.getUniformLocation(program, "uPitch"),
        progress: gl.getUniformLocation(program, "uProgress"),
        steps: gl.getUniformLocation(program, "uPopSteps"),
        group: gl.getUniformLocation(program, "uPopGroup"),
        jitter: gl.getUniformLocation(program, "uPopJitter"),
        blob: gl.getUniformLocation(program, "uPopBlob"),
        noiseScale: gl.getUniformLocation(program, "uPopNoiseScale"),
        band: gl.getUniformLocation(program, "uBand"),
        shrinkSteps: gl.getUniformLocation(program, "uShrinkSteps"),
        exit: gl.getUniformLocation(program, "uExit"),
      };
      return true;
    } catch (error) {
      failed = true;
      gl = null;
      program = null;
      return false;
    }
  }

  function draw(t, exitMode) {
    if (!init()) return;
    const rect = cover.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (cover.width !== width || cover.height !== height) {
      cover.width = width;
      cover.height = height;
    }
    const exitFlag = exitMode ? 1 : 0;
    const key = width + "x" + height + ":" + t.toFixed(5) + ":" + exitFlag;
    if (key === lastKey) return;
    lastKey = key;
    const pitch = Math.max(1, Math.floor(width / 128 + 0.5));
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform2f(locations.resolution, width, height);
    gl.uniform1f(locations.pitch, pitch);
    gl.uniform1f(locations.progress, t);
    gl.uniform1f(locations.exit, exitFlag);
    gl.uniform1f(locations.steps, 20);
    gl.uniform1f(locations.group, 2);
    gl.uniform1f(locations.jitter, ABOUT_HASH_WEIGHT);
    gl.uniform1f(locations.blob, ABOUT_BLOB_WEIGHT);
    gl.uniform1f(locations.noiseScale, 0.06);
    gl.uniform1f(locations.band, ABOUT_BAND);
    gl.uniform1f(locations.shrinkSteps, ABOUT_SHRINK_STEPS);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function deactivate() {
    root.classList.remove("about-ready", "about-pinned", "about-revealed");
    cover.hidden = true;
    lastKey = "";
  }

  function sync() {
    if (query.matches) {
      deactivate();
      return;
    }
    if (failed) {
      deactivate();
      return;
    }
    if (!init()) {
      deactivate();
      return;
    }
    root.classList.add("about-ready");
    const rect = stage.getBoundingClientRect();
    const height = window.innerHeight || 1;
    const pin = height * ABOUT_PIN;
    const top = rect.top;
    const next = document.getElementById("works");
    const nextTop = next ? next.getBoundingClientRect().top : Infinity;

    if (nextTop <= 0.75) {
      root.classList.remove("about-pinned", "about-revealed");
      cover.hidden = true;
      lastKey = "";
      return;
    }
    if (top > pin) {
      root.classList.remove("about-pinned", "about-revealed");
      cover.hidden = true;
      lastKey = "";
      return;
    }
    root.classList.remove("about-revealed");
    root.classList.add("about-pinned");
    const enterT = Math.max(0, Math.min(1, (pin - top) / pin));
    if (enterT < 1) {
      if (cover.hidden) {
        cover.hidden = false;
        lastKey = "";
      }
      draw(enterT, false);
      return;
    }
    const exitDist = height * ABOUT_EXIT;
    if (nextTop > exitDist) {
      cover.hidden = true;
      lastKey = "";
      return;
    }
    const exitT = Math.max(0, Math.min(1, 1 - nextTop / exitDist));
    if (cover.hidden) {
      cover.hidden = false;
      lastKey = "";
    }
    draw(exitT, true);
  }

  window.addEventListener("scroll", sync);
  window.addEventListener("resize", sync);
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", sync);
  } else if (typeof query.addListener === "function") {
    query.addListener(sync);
  }
  sync();
}

setupAboutCover();

function setupWorks() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (
    typeof window.matchMedia !== "function" ||
    typeof window.addEventListener !== "function"
  ) {
    return;
  }
  const root = document.documentElement;
  const works = document.getElementById("works");
  const text = document.getElementById("works-look-text");
  const cursor = document.getElementById("works-look-cursor");
  if (
    !root ||
    !root.classList ||
    !works ||
    !text ||
    !cursor ||
    typeof works.getBoundingClientRect !== "function"
  ) {
    return;
  }
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!query || typeof query.matches !== "boolean") return;

  const WORD = "Look.";
  const LEAD = 130;
  const INTERVAL = 60;
  const BLINK = 500;
  let active = false;
  let run = 0;
  let timers = [];
  let cursorTimer = 0;

  function clearTimers() {
    for (const id of timers) window.clearTimeout(id);
    timers = [];
  }

  function paint(count) {
    text.textContent = WORD.slice(0, count);
    cursor.classList.add("is-typing");
    window.clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(
      () => cursor.classList.remove("is-typing"),
      BLINK,
    );
  }

  function stop() {
    run += 1;
    clearTimers();
    window.clearTimeout(cursorTimer);
    cursor.classList.remove("is-typing");
  }

  function reset() {
    stop();
    text.textContent = "";
  }

  function showStatic() {
    stop();
    text.textContent = WORD;
  }

  function startTyping() {
    stop();
    const id = ++run;
    paint(0);
    for (let i = 1; i <= WORD.length; i += 1) {
      timers.push(
        window.setTimeout(() => {
          if (id === run) paint(i);
        }, LEAD + (i - 1) * INTERVAL),
      );
    }
  }

  function sync() {
    if (query.matches) {
      if (active) {
        active = false;
        root.classList.remove("works-active");
      }
      showStatic();
      return;
    }
    const worksActive = works.getBoundingClientRect().top <= 0.75;
    if (worksActive === active) return;
    active = worksActive;
    root.classList.toggle("works-active", active);
    if (active) {
      startTyping();
    } else {
      reset();
    }
  }

  window.addEventListener("scroll", sync, { passive: true });
  window.addEventListener("resize", sync);
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", sync);
  } else if (typeof query.addListener === "function") {
    query.addListener(sync);
  }

  root.classList.add("works-ready");
  if (query.matches) {
    showStatic();
    return;
  }
  reset();
  sync();
}
setupWorks();

function setupHello() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (
    typeof window.matchMedia !== "function" ||
    typeof window.addEventListener !== "function"
  ) {
    return;
  }
  const hello = document.getElementById("hello");
  const line = hello ? hello.querySelector(".hello__line") : null;
  const text = document.getElementById("hello-text");
  const cursor = document.getElementById("hello-cursor");
  const scene = document.getElementById("scene-spacer");
  const works = document.getElementById("works");
  const root = document.documentElement;
  if (!hello || !line || !text || !cursor || !scene) return;
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!query || typeof query.matches !== "boolean") return;

  const WORD = "Hello.";
  const START = 0.74;
  const LEAD = 130;
  const INTERVAL = 60;
  const BLINK = 500;
  const WIPE = 0.6;
  const ABOUT_EXIT = 0.45;
  // same halftone rules as setupAboutCover
  const BAND = 0.26;
  const POP_STEPS = 20;
  const GROUP = 2;
  const BLOB_WEIGHT = 0.12;
  const JITTER_WEIGHT = 0.07;
  const NOISE_SCALE = 0.06;
  const SHRINK_STEPS = 5;

  let started = false;
  let run = 0;
  let timers = [];
  let cursorTimer = 0;
  let shown = -1;

  const fract = (x) => x - Math.floor(x);
  const popHash = (x, y) =>
    fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

  function popNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = popHash(ix, iy);
    const b = popHash(ix + 1, iy);
    const c = popHash(ix, iy + 1);
    const d = popHash(ix + 1, iy + 1);
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
  }

  function radiusCurve(d) {
    const dd = Math.max(0, Math.min(1, d));
    const u = Math.max(0, Math.min(1, (dd - 0.7) / 0.3));
    const edge = u * u * (3 - 2 * u);
    const coefficient = dd < 0.7 ? 0.5 : 0.5 + (0.71 - 0.5) * edge;
    return coefficient * Math.sqrt(dd);
  }

  function clearMask() {
    line.style.webkitMaskImage = "";
    line.style.maskImage = "";
  }

  // Clip the line with the same white halftone dots the cover shows.
  // progress is the dot field's own 0..1 (1-exitT when reverse is true).
  function updateMask(progress, reverse) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth || 1;
    const H = window.innerHeight || 1;
    const Wd = Math.max(1, Math.round(W * dpr));
    const Hd = Math.max(1, Math.round(H * dpr));
    const pitch = Math.max(1, Math.floor(Wd / 128 + 0.5));
    const rect = line.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      clearMask();
      return 0;
    }
    const lx0 = rect.left * dpr;
    const lx1 = rect.right * dpr;
    const ly0 = (H - rect.bottom) * dpr;
    const ly1 = (H - rect.top) * dpr;
    const cx0 = Wd * 0.5;
    const cy0 = Hd * 0.5;
    const c = Math.SQRT1_2;
    const s = Math.SQRT1_2;
    const mx = (lx0 + lx1) / 2 - cx0;
    const my = (ly0 + ly1) / 2 - cy0;
    const qx = (c * mx + s * my) / pitch;
    const qy = (-s * mx + c * my) / pitch;
    const pad = Math.hypot((lx1 - lx0) / 2, (ly1 - ly0) / 2) + pitch;
    const range = Math.ceil(pad / pitch) + 1;
    const circles = [];

    for (let j = Math.floor(qy - range); j <= Math.ceil(qy + range); j += 1) {
      for (let i = Math.floor(qx - range); i <= Math.ceil(qx + range); i += 1) {
        const centerQx = i + 0.5;
        const centerQy = j + 0.5;
        const X = cx0 + pitch * (c * centerQx - s * centerQy);
        const Y = cy0 + pitch * (s * centerQx + c * centerQy);
        if (X < lx0 - pitch || X > lx1 + pitch || Y < ly0 - pitch || Y > ly1 + pitch) {
          continue;
        }
        const gx = Math.floor(i / GROUP);
        const gy = Math.floor(j / GROUP);
        const gcx = (gx + 0.5) * GROUP;
        const gcy = (gy + 0.5) * GROUP;
        const gX = cx0 + pitch * (c * gcx - s * gcy);
        const gY = cy0 + pitch * (s * gcx + c * gcy);
        const vertical = Math.max(0, Math.min(1, gY / Hd));
        const order = reverse ? 1 - vertical : vertical;
        const blob = popNoise(
          gcx * NOISE_SCALE + 7.3,
          gcy * NOISE_SCALE + 4.1,
        );
        const h = popHash(gx + 17, gy + 31);
        const envelope = 4 * order * (1 - order);
        const rank = Math.max(
          0,
          Math.min(
            1,
            order +
              envelope *
                ((blob * 2 - 1) * BLOB_WEIGHT + (h * 2 - 1) * JITTER_WEIGHT),
          ),
        );
        const stepped = (Math.floor(rank * POP_STEPS) + 1) / POP_STEPS;
        const cutoff = (stepped + BAND) / (1 + BAND);
        if (progress >= cutoff) continue;
        const edge = Math.max(
          0,
          Math.min(1, ((cutoff - progress) * (1 + BAND)) / BAND),
        );
        const edgeStep = Math.floor(edge * SHRINK_STEPS) / SHRINK_STEPS;
        const radius = radiusCurve(edgeStep) * pitch;
        if (radius <= 0.2) continue;
        if (
          X + radius < lx0 ||
          X - radius > lx1 ||
          Y + radius < ly0 ||
          Y - radius > ly1
        ) {
          continue;
        }
        const cx = X / dpr - rect.left;
        const cy = H - Y / dpr - rect.top;
        circles.push(
          '<circle cx="' +
            cx.toFixed(2) +
            '" cy="' +
            cy.toFixed(2) +
            '" r="' +
            (radius / dpr).toFixed(2) +
            '"/>',
        );
      }
    }

    if (!circles.length) {
      clearMask();
      return 0;
    }
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      rect.width.toFixed(2) +
      '" height="' +
      rect.height.toFixed(2) +
      '" viewBox="0 0 ' +
      rect.width.toFixed(2) +
      " " +
      rect.height.toFixed(2) +
      '"><g fill="#000">' +
      circles.join("") +
      "</g></svg>";
    const url =
      'url("data:image/svg+xml;base64,' + window.btoa(svg) + '")';
    line.style.webkitMaskImage = url;
    line.style.maskImage = url;
    line.style.webkitMaskRepeat = "no-repeat";
    line.style.maskRepeat = "no-repeat";
    line.style.webkitMaskSize = "100% 100%";
    line.style.maskSize = "100% 100%";
    line.style.maskMode = "alpha";
    return circles.length;
  }

  function clearTimers() {
    for (const id of timers) window.clearTimeout(id);
    timers = [];
  }

  function clearClip() {
    hello.style.clipPath = "";
    hello.style.webkitClipPath = "";
  }

  function paint(count) {
    if (count !== shown) {
      shown = count;
      text.textContent = WORD.slice(0, count);
    }
    cursor.classList.add("is-typing");
    window.clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(
      () => cursor.classList.remove("is-typing"),
      BLINK,
    );
  }

  function reset() {
    run += 1;
    clearTimers();
    window.clearTimeout(cursorTimer);
    started = false;
    shown = -1;
    text.textContent = "";
    cursor.classList.remove("is-typing");
    clearMask();
    clearClip();
  }

  function start() {
    clearTimers();
    window.clearTimeout(cursorTimer);
    const id = ++run;
    started = true;
    paint(0);
    for (let i = 1; i <= WORD.length; i += 1) {
      timers.push(
        window.setTimeout(() => {
          if (id === run) paint(i);
        }, LEAD + (i - 1) * INTERVAL),
      );
    }
  }

  function showFullHello() {
    run += 1;
    clearTimers();
    window.clearTimeout(cursorTimer);
    started = true;
    shown = WORD.length;
    text.textContent = WORD;
    cursor.classList.remove("is-typing");
  }

  function sync() {
    if (query.matches) {
      if (started || shown !== -1 || !hello.hidden) reset();
      hello.hidden = true;
      clearMask();
      clearClip();
      return;
    }
    const height = window.innerHeight || 1;
    const length = Math.max(1, scene.offsetHeight - height);
    const raw = Math.max(0, (window.scrollY || 0) / length);
    const worksReady = root.classList.contains("works-ready");
    const worksTop = works && typeof works.getBoundingClientRect === "function"
      ? works.getBoundingClientRect().top
      : Infinity;

    if (worksReady && worksTop <= 0.75) {
      if (started || shown !== -1) reset();
      hello.hidden = true;
      clearMask();
      clearClip();
      return;
    }

    if (raw < START) {
      if (started || shown !== -1) reset();
      hello.hidden = true;
      clearMask();
      clearClip();
      return;
    }
    if (raw < 1) {
      if (!started) start();
      hello.hidden = false;
      clearMask();
      clearClip();
      return;
    }

    const exitDist = height * ABOUT_EXIT;
    if (worksReady && worksTop > 0.75 && worksTop < exitDist) {
      if (!started || shown !== WORD.length) showFullHello();
      clearClip();
      hello.hidden = false;
      const exitT = Math.max(0, Math.min(1, 1 - worksTop / exitDist));
      const count = updateMask(1 - exitT, true);
      if (count === 0) hello.hidden = true;
      return;
    }

    clearClip();
    if (!started) {
      hello.hidden = true;
      clearMask();
      return;
    }
    const wipeT = Math.max(0, Math.min(1, (raw - 1) / WIPE));
    if (wipeT <= 0) {
      hello.hidden = false;
      clearMask();
      return;
    }
    if (wipeT >= 1) {
      hello.hidden = true;
      clearMask();
      return;
    }
    hello.hidden = false;
    const count = updateMask(wipeT, false);
    if (count === 0) hello.hidden = true;
  }

  window.addEventListener("scroll", sync);
  window.addEventListener("resize", sync);
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", sync);
  } else if (typeof query.addListener === "function") {
    query.addListener(sync);
  }
  sync();
}
setupHello();

function setupWheelScroll() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (
    typeof window.addEventListener !== "function" ||
    typeof window.matchMedia !== "function" ||
    typeof window.requestAnimationFrame !== "function"
  ) {
    return;
  }
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!query || typeof query.matches !== "boolean") return;

  const TAU = 0.12;
  const LINE_PX = 32;
  let target = 0;
  let current = 0;
  let frame = 0;
  let lastTime = 0;

  function maxScroll() {
    return Math.max(
      0,
      document.documentElement.scrollHeight - (window.innerHeight || 1),
    );
  }

  function write(y) {
    try {
      window.scrollTo({
        top: y,
        left: window.scrollX || 0,
        behavior: "instant",
      });
    } catch (error) {
      window.scrollTo(0, y);
    }
  }

  function stop() {
    if (!frame) return;
    window.cancelAnimationFrame(frame);
    frame = 0;
    document.documentElement.style.scrollBehavior = "";
  }

  function cancel() {
    stop();
    current = window.scrollY || 0;
    target = current;
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
    lastTime = now;
    target = Math.min(target, maxScroll());
    const k = 1 - Math.exp(-dt / TAU);
    current += (target - current) * k;
    if (Math.abs(target - current) < 0.35) current = target;
    write(current);
    if (current !== target) {
      frame = window.requestAnimationFrame(tick);
    } else {
      document.documentElement.style.scrollBehavior = "";
    }
  }

  function start() {
    if (frame) return;
    document.documentElement.style.scrollBehavior = "auto";
    lastTime = performance.now();
    frame = window.requestAnimationFrame(tick);
  }

  window.addEventListener(
    "wheel",
    (event) => {
      if (query.matches || event.ctrlKey) return;
      const dy = event.deltaY;
      const dx = event.deltaX;
      if (!dy || Math.abs(dy) <= Math.abs(dx)) return;
      event.preventDefault();
      const unit =
        event.deltaMode === 1
          ? LINE_PX
          : event.deltaMode === 2
            ? window.innerHeight || 1
            : 1;
      if (!frame) {
        current = window.scrollY || 0;
        target = current;
      }
      target = Math.max(0, Math.min(maxScroll(), target + dy * unit));
      start();
    },
    { passive: false },
  );

  window.addEventListener("keydown", cancel, { passive: true });
  window.addEventListener("pointerdown", cancel, {
    passive: true,
    capture: true,
  });
  window.addEventListener("touchstart", cancel, {
    passive: true,
    capture: true,
  });
  window.addEventListener("resize", cancel);
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", cancel);
  } else if (typeof query.addListener === "function") {
    query.addListener(cancel);
  }
}

setupWheelScroll();
