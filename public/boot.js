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
    "  float blob = popNoise(groupCenterQ * uPopNoiseScale + vec2(7.3, 4.1));" +
    "  float h = popHash(groupId + vec2(17.0, 31.0));" +
    "  float envelope = 4.0 * vertical * (1.0 - vertical);" +
    "  float rank = clamp(vertical + envelope * ((blob * 2.0 - 1.0) * uPopBlob + (h * 2.0 - 1.0) * uPopJitter), 0.0, 1.0);" +
    "  float stepped = (floor(rank * uPopSteps) + 1.0) / uPopSteps;" +
    "  float cutoff = (stepped + uBand) / (1.0 + uBand);" +
    "  float alive = 1.0 - step(cutoff, uProgress);" +
    "  float edge = clamp((cutoff - uProgress) * (1.0 + uBand) / uBand, 0.0, 1.0);" +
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
      };
      return true;
    } catch (error) {
      failed = true;
      gl = null;
      program = null;
      return false;
    }
  }

  function draw(t) {
    if (!init()) return;
    const rect = cover.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (cover.width !== width || cover.height !== height) {
      cover.width = width;
      cover.height = height;
    }
    const key = width + "x" + height + ":" + t.toFixed(5);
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
    if (top > pin) {
      root.classList.remove("about-pinned", "about-revealed");
      cover.hidden = true;
      lastKey = "";
      return;
    }
    if (top > 0) {
      root.classList.remove("about-revealed");
      root.classList.add("about-pinned");
      if (cover.hidden) cover.hidden = false;
      const t = Math.max(0, Math.min(1, (pin - top) / pin));
      draw(t);
      return;
    }
    root.classList.remove("about-pinned");
    root.classList.add("about-revealed");
    cover.hidden = true;
    lastKey = "";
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
