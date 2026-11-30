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
  const canvas = {
    width: 0,
    height: 0,
    clientWidth: viewport.width,
    clientHeight: viewport.height,
    addEventListener() {},
    getContext: () => gl,
  };

  let frames = 0;
  const errors = [];

  const context = {
    console: {
      log() {},
      error(...args) {
        errors.push(args.map(String).join(" "));
      },
    },
    document: {
      getElementById: () => canvas,
      body: { textContent: "" },
      documentElement: { scrollHeight: viewport.scrollHeight },
    },
    window: {
      scrollY: 0,
      innerHeight: viewport.height,
      devicePixelRatio: viewport.pixelRatio,
      addEventListener() {},
      cancelAnimationFrame() {},
    },
    performance: { now: () => 1000 },
    requestAnimationFrame(callback) {
      if (frames >= viewport.frames) return 0;
      frames += 1;
      callback(1000 + frames * 16);
      return frames;
    },
  };

  return { context, canvas, errors, frameCount: () => frames };
}

module.exports = { createGL, createPage };
