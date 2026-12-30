function createGL() {
  const stats = { draws: 0, uniforms: 0, frames: 0, uniformCalls: {}, lastModel: null };
  const constants = {
    COMPILE_STATUS: 1,
    LINK_STATUS: 2,
    ACTIVE_UNIFORMS: 3,
    MAX_SAMPLES: 4,
    FRAMEBUFFER_COMPLETE: 5,
    FLOAT: 10,
    FLOAT_VEC2: 11,
    FLOAT_VEC3: 12,
    FLOAT_VEC4: 13,
    INT: 14,
    BOOL: 15,
    SAMPLER_2D: 16,
  };
  const uniformTypes = {
    float: "FLOAT",
    vec2: "FLOAT_VEC2",
    vec3: "FLOAT_VEC3",
    vec4: "FLOAT_VEC4",
    int: "INT",
    bool: "BOOL",
    sampler2D: "SAMPLER_2D",
  };

  const gl = new Proxy(constants, {
    get(target, property) {
      if (property in target) return target[property];
      if (typeof property !== "string") return undefined;
      if (/^[A-Z0-9_]+$/.test(property)) return 100;
      switch (property) {
        case "getShaderParameter":
          return () => true;
        case "getProgramParameter":
          return (program, name) => {
            if (name === constants.ACTIVE_UNIFORMS) {
              return program && program.uniforms ? program.uniforms.length : 0;
            }
            if (name === constants.MAX_SAMPLES) return 4;
            return true;
          };
        case "createShader":
          return () => ({ source: "" });
        case "shaderSource":
          return (shader, source) => {
            shader.source = source;
          };
        case "createProgram":
          return () => ({ shaders: [], uniforms: [] });
        case "attachShader":
          return (program, shader) => {
            program.shaders.push(shader);
          };
        case "linkProgram":
          return (program) => {
            const names = new Set();
            const uniforms = [];
            for (const shader of program.shaders) {
              const pattern =
                /\buniform\s+(float|vec2|vec3|vec4|int|bool|sampler2D)\s+(\w+)\s*;/g;
              let match;
              while ((match = pattern.exec(shader.source))) {
                if (names.has(match[2])) continue;
                names.add(match[2]);
                uniforms.push({
                  name: match[2],
                  type: constants[uniformTypes[match[1]]],
                });
              }
            }
            program.uniforms = uniforms;
          };
        case "getUniformLocation":
          return (program, name) => ({ name });
        case "getActiveUniform":
          return (program, index) => program.uniforms[index];
        case "getAttribLocation":
          return () => 0;
        case "checkFramebufferStatus":
          return () => constants.FRAMEBUFFER_COMPLETE;
        case "getShaderInfoLog":
        case "getProgramInfoLog":
          return () => "";
        case "uniform1f":
        case "uniform1i":
        case "uniform2f":
        case "uniform2fv":
        case "uniform3fv":
        case "uniform4fv":
          return (location) => {
            stats.uniforms += 1;
            if (location && location.name) {
              stats.uniformCalls[location.name] =
                (stats.uniformCalls[location.name] || 0) + 1;
            }
          };
        case "uniformMatrix4fv":
          return (location, transpose, value) => {
            stats.uniforms += 1;
            if (location && location.name) {
              stats.uniformCalls[location.name] =
                (stats.uniformCalls[location.name] || 0) + 1;
              if (location.name === "uModel") {
                stats.lastModel = Array.from(value);
              }
            }
          };
        case "drawArrays":
        case "drawElements":
          return () => {
            stats.draws += 1;
          };
        default:
          return () => undefined;
      }
    },
  });

  return { gl, stats };
}

function createPage(gl, viewport) {
  const counts = {
    getElementById: 0,
    clientWidth: 0,
    clientHeight: 0,
    innerHeight: 0,
    devicePixelRatio: 0,
    offsetHeight: 0,
  };

  const hint = { hidden: true };
  const canvasListeners = {};
  let capturedPointer = null;
  const canvas = {
    width: 0,
    height: 0,
    classList: { add() {}, remove() {} },
    addEventListener(type, listener) {
      (canvasListeners[type] ||= []).push(listener);
    },
    getContext: () => gl,
    getBoundingClientRect() {
      return { left: 0, top: 0, width: viewport.width, height: viewport.height };
    },
    setPointerCapture(id) {
      capturedPointer = id;
    },
    releasePointerCapture(id) {
      if (capturedPointer === id) capturedPointer = null;
    },
    hasPointerCapture(id) {
      return capturedPointer === id;
    },
  };

  Object.defineProperties(canvas, {
    clientWidth: {
      get() {
        counts.clientWidth += 1;
        return viewport.width;
      },
    },
    clientHeight: {
      get() {
        counts.clientHeight += 1;
        return viewport.height;
      },
    },
  });

  const spacer = {};
  Object.defineProperty(spacer, "offsetHeight", {
    get() {
      counts.offsetHeight += 1;
      return viewport.scrollHeight;
    },
  });
  spacer.getBoundingClientRect = () => ({
    top: 0,
    left: 0,
    width: viewport.width,
    height: viewport.scrollHeight,
  });

  let frames = 0;
  const errors = [];
  const windowListeners = {};
  let motionListenerCount = 0;
  const motionQueries = [];
  const visibilityObservers = [];

  const windowObject = {
    scrollY: 0,
    addEventListener(type, listener) {
      (windowListeners[type] ||= []).push(listener);
    },
    cancelAnimationFrame() {},
    matchMedia(query) {
      const listeners = [];
      const queryObject = {
        media: query,
        get matches() {
          return viewport.reducedMotion === true;
        },
        addEventListener(type, listener) {
          if (type === "change") {
            listeners.push(listener);
            motionListenerCount += 1;
          }
        },
        removeEventListener(type, listener) {
          if (type !== "change") return;
          const index = listeners.indexOf(listener);
          if (index >= 0) {
            listeners.splice(index, 1);
            motionListenerCount -= 1;
          }
        },
        emitChange() {
          for (const listener of listeners) {
            listener({ media: query, matches: this.matches });
          }
        },
      };
      motionQueries.push(queryObject);
      return queryObject;
    },
  };

  if (viewport.visibility) {
    windowObject.IntersectionObserver = function (callback, options) {
      this.callback = callback;
      this.options = options;
      this.targets = [];
      this.connected = true;
      visibilityObservers.push(this);
    };
    windowObject.IntersectionObserver.prototype.observe = function (target) {
      this.targets.push(target);
    };
    windowObject.IntersectionObserver.prototype.disconnect = function () {
      this.targets = [];
      this.connected = false;
    };
  }

  Object.defineProperties(windowObject, {
    innerHeight: {
      get() {
        counts.innerHeight += 1;
        return viewport.height;
      },
    },
    devicePixelRatio: {
      get() {
        counts.devicePixelRatio += 1;
        return viewport.pixelRatio;
      },
    },
  });

  const context = {
    console: {
      log() {},
      error(...args) {
        errors.push(args.map(String).join(" "));
      },
    },
    document: {
      getElementById(id) {
        counts.getElementById += 1;
        if (id === "scene-spacer") return spacer;
        if (id === "drag-hint") return hint;
        return canvas;
      },
      body: { textContent: "" },
      documentElement: { scrollHeight: viewport.scrollHeight },
    },
    window: windowObject,
    performance: { now: () => 1000 + frames * 16 },
    requestAnimationFrame(callback) {
      if (frames >= viewport.frames) return 0;
      frames += 1;
      callback(1000 + frames * 16);
      return frames;
    },
  };

  return {
    context,
    canvas,
    canvasListeners,
    hint,
    errors,
    frameCount: () => frames,
    dispatchWindow(type) {
      for (const listener of windowListeners[type] || []) listener({});
    },
    counts,
    motionQueries,
    visibilityObservers: () => visibilityObservers,
    setSceneIntersecting(isIntersecting, ratio) {
      const intersectionRatio =
        ratio === undefined ? (isIntersecting ? 1 : 0) : ratio;
      for (const observer of visibilityObservers) {
        if (!observer.connected) continue;
        observer.callback([{ isIntersecting, intersectionRatio }]);
      }
    },
    motionListenerCount: () => motionListenerCount,
    resize() {
      for (const listener of windowListeners.resize || []) listener({});
    },
    setReducedMotion(value) {
      viewport.reducedMotion = value;
      for (const query of motionQueries) query.emitChange();
    },
  };
}

module.exports = { createGL, createPage };
