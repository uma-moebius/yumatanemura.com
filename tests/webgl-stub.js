function createGL() {
  const stats = { draws: 0, uniforms: 0, frames: 0 };
  const constants = {
    COMPILE_STATUS: 1,
    LINK_STATUS: 2,
    ACTIVE_UNIFORMS: 3,
    MAX_SAMPLES: 4,
    FRAMEBUFFER_COMPLETE: 5,
  };

  const gl = new Proxy(constants, {
    get(target, property) {
      if (property in target) return target[property];
      if (typeof property !== "string") return undefined;
      if (/^[A-Z0-9_]+$/.test(property)) return 100;
      switch (property) {
        case "getShaderParameter":
        case "getProgramParameter":
          return (program, name) => {
            if (name === constants.ACTIVE_UNIFORMS) return 0;
            if (name === constants.MAX_SAMPLES) return 4;
            return true;
          };
        case "getUniformLocation":
          return () => ({});
        case "getActiveUniform":
          return () => ({ name: "uScene", type: 100 });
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
        case "uniformMatrix4fv":
          return () => {
            stats.uniforms += 1;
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

  const canvas = {
    width: 0,
    height: 0,
    addEventListener() {},
    getContext: () => gl,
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

  let frames = 0;
  const errors = [];
  const windowListeners = {};
  let motionListenerCount = 0;
  const motionQueries = [];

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
        return id === "scene-spacer" ? spacer : canvas;
      },
      body: { textContent: "" },
      documentElement: { scrollHeight: viewport.scrollHeight },
    },
    window: windowObject,
    performance: { now: () => 1000 },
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
    errors,
    frameCount: () => frames,
    counts,
    motionQueries,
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
