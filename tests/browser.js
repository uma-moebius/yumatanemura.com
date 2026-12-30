const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const MEDIA = path.join(PUBLIC, "media");

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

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

function parseGlobalHeaders(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const headers = {};
  let inGlobalBlock = false;
  for (const line of lines) {
    if (!inGlobalBlock) {
      if (line.trim() === "/*") inGlobalBlock = true;
      continue;
    }
    if (line.trim() === "") continue;
    if (!/^\s/.test(line)) break;
    const match = /^\s+([A-Za-z0-9-]+):\s*(.*)$/.exec(line);
    if (match) headers[match[1].toLowerCase()] = match[2];
  }
  return headers;
}

const GLOBAL_HEADERS = parseGlobalHeaders(path.join(PUBLIC, "_headers"));
if (!GLOBAL_HEADERS["content-security-policy"]) {
  throw new Error("public/_headers has no /* Content-Security-Policy");
}

const NOT_FOUND_HTML = fs.readFileSync(path.join(PUBLIC, "404.html"));
const INDEX_HTML = fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8");

function createStaticServer() {
  return http.createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Method Not Allowed");
      return;
    }
    let pathname = null;
    try {
      pathname = decodeURIComponent(
        new URL(request.url, "http://127.0.0.1").pathname,
      );
    } catch (error) {
      pathname = null;
    }
    const send = (status, body, extension) => {
      const headers = {
        ...GLOBAL_HEADERS,
        "Content-Type":
          CONTENT_TYPES[extension] || "application/octet-stream",
        "Content-Length": body.length,
      };
      response.writeHead(status, headers);
      if (request.method === "HEAD") response.end();
      else response.end(body);
    };
    const sendNotFound = () => send(404, NOT_FOUND_HTML, ".html");
    if (pathname === null || pathname.includes("\0")) {
      sendNotFound();
      return;
    }
    if (pathname === "/favicon.ico") {
      response.writeHead(204, { ...GLOBAL_HEADERS, "Content-Length": 0 });
      response.end();
      return;
    }
    const relative = pathname === "/" ? "/index.html" : pathname;
    const resolved = path.resolve(PUBLIC, "." + relative);
    if (resolved !== PUBLIC && !resolved.startsWith(PUBLIC + path.sep)) {
      sendNotFound();
      return;
    }
    let stat = null;
    try {
      stat = fs.statSync(resolved);
    } catch (error) {
      stat = null;
    }
    if (!stat || !stat.isFile()) {
      sendNotFound();
      return;
    }
    let body = null;
    try {
      body = fs.readFileSync(resolved);
    } catch (error) {
      sendNotFound();
      return;
    }
    send(200, body, path.extname(resolved).toLowerCase());
  });
}

async function startServer() {
  const server = createStaticServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  return { server, origin: `http://127.0.0.1:${port}` };
}

function closeServer(server) {
  return new Promise((resolve) => {
    server.close(() => resolve());
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
  });
}

const LOCAL_MEDIA_FILES = fs.existsSync(MEDIA)
  ? new Set(
      fs
        .readdirSync(MEDIA)
        .filter((name) => /^[a-z0-9-]+\.webp$/.test(name)),
    )
  : new Set();

const LIVE_MEDIA = process.env.LIVE_MEDIA === "1";

function parseMediaDimensions(html) {
  const dimensions = new Map();
  for (const tag of html.match(/<img\b[^>]*>/g) || []) {
    const src = /\bsrc="(https:\/\/media\.yumatanemura\.com\/[^"]+)"/.exec(tag);
    const width = /\bwidth="(\d+)"/.exec(tag);
    const height = /\bheight="(\d+)"/.exec(tag);
    if (!src || !width || !height) continue;
    const name = new URL(src[1]).pathname.replace(/^\//, "");
    dimensions.set(name, {
      width: Number(width[1]),
      height: Number(height[1]),
    });
  }
  return dimensions;
}

const MEDIA_DIMENSIONS = parseMediaDimensions(INDEX_HTML);

function placeholderSvg(name) {
  const size = MEDIA_DIMENSIONS.get(name) || { width: 1, height: 1 };
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${size.width} ${size.height}"><rect width="100%" height="100%" fill="#fff"/></svg>`,
  );
}

async function installMediaRoute(context) {
  await context.route("https://media.yumatanemura.com/**", async (route) => {
    const url = new URL(route.request().url());
    const name = url.pathname.replace(/^\//, "");
    if (LOCAL_MEDIA_FILES.has(name)) {
      try {
        await route.fulfill({
          status: 200,
          contentType: "image/webp",
          body: fs.readFileSync(path.join(MEDIA, name)),
        });
        return;
      } catch (error) {
        // Fall through to placeholder or live URL if the local file cannot be served.
      }
    }
    if (LIVE_MEDIA) {
      try {
        await route.continue();
      } catch (error) {
        // The page or context closed while a request was in flight.
      }
      return;
    }
    try {
      await route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: placeholderSvg(name),
      });
    } catch (error) {
      // The page or context closed while a request was in flight.
    }
  });
}

function installCspCollector() {
  window.__cspViolations = [];
  document.addEventListener("securitypolicyviolation", (event) => {
    window.__cspViolations.push({
      directive: event.violatedDirective,
      blockedURI: event.blockedURI,
      sourceFile: event.sourceFile,
      lineNumber: event.lineNumber,
      sample: event.sample,
    });
  });
}

function installRuntimeProbe() {
  const probe = {
    contexts: [],
    draws: { scene: 0, "about-cover": 0 },
    multisampleAllocations: 0,
    blits: 0,
  };
  window.__runtimeProbe = probe;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const context = originalGetContext.call(this, type, ...args);
    if (type === "webgl2") {
      const options = args[0] || {};
      probe.contexts.push({
        id: this.id,
        alpha: options.alpha,
        antialias: options.antialias,
        created: context !== null,
      });
    }
    return context;
  };
  for (const name of ["drawArrays", "drawElements"]) {
    const original = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      const id = this.canvas && this.canvas.id;
      if (Object.prototype.hasOwnProperty.call(probe.draws, id)) {
        probe.draws[id] += 1;
      }
      return original.apply(this, args);
    };
  }
  const multisample =
    WebGL2RenderingContext.prototype.renderbufferStorageMultisample;
  if (multisample) {
    WebGL2RenderingContext.prototype.renderbufferStorageMultisample =
      function (...args) {
        probe.multisampleAllocations += 1;
        return multisample.apply(this, args);
      };
  }
  const blit = WebGL2RenderingContext.prototype.blitFramebuffer;
  if (blit) {
    WebGL2RenderingContext.prototype.blitFramebuffer = function (...args) {
      probe.blits += 1;
      return blit.apply(this, args);
    };
  }
}

function attachDiagnostics(page) {
  const state = {
    pageErrors: [],
    consoleErrors: [],
    requestFailures: [],
    httpErrors: [],
  };
  page.on("pageerror", (error) => {
    state.pageErrors.push(
      String(error && error.stack ? error.stack : error),
    );
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      state.consoleErrors.push({
        text: message.text(),
        url: message.location().url,
      });
    }
  });
  page.on("requestfailed", (request) => {
    const failure = request.failure();
    const errorText =
      failure && failure.errorText ? failure.errorText : "failed";
    // Reload and navigation cancel in-flight lazy image loads with ERR_ABORTED.
    if (errorText === "net::ERR_ABORTED") return;
    state.requestFailures.push(
      `${request.method()} ${request.url()} :: ${errorText}`,
    );
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      state.httpErrors.push(`${response.status()} ${response.url()}`);
    }
  });
  return state;
}

function readCspViolations(page) {
  return page.evaluate(() => (window.__cspViolations || []).slice());
}

async function waitFor(page, fn, arg, timeout) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
    return true;
  } catch (error) {
    return false;
  }
}

function wallExpectedCounts() {
  const shapes = [...INDEX_HTML.matchAll(/<figure\b[^>]*\bclass="[^"]*\bmedia__piece\b[^"]*"[^>]*>/g)];
  return { total: shapes.length };
}

const homeTextSpec = {
  fonts: {
    siteTitle: "header .site-title",
    label: ".label",
    link: ".link",
    aboutName: ".about__name",
    aboutEmail: ".about__links .link",
    footerCopyright: ".footer__copyright",
    footerRepo: ".footer__repo .link",
    dragHint: "#drag-hint",
    fallback: "#scene-fallback",
    look: "#media-look",
  },
  targets: {
    aboutEmail: ".about__links .link",
    footerRepo: ".footer__repo .link",
  },
  contrasts: [
    { name: "aboutEmail", selector: ".about__links .link", bg: [18, 18, 22] },
    { name: "aboutName", selector: ".about__name", bg: [18, 18, 22] },
    {
      name: "footerCopyright",
      selector: ".footer__copyright",
      bg: [255, 255, 255],
    },
    {
      name: "footerRepo",
      selector: ".footer__repo .link",
      bg: [255, 255, 255],
    },
    { name: "mediaLook", selector: "#media-look", bg: [255, 255, 255] },
    {
      name: "siteTitleOnWhite",
      selector: "header .site-title",
      bg: [255, 255, 255],
      mode: "difference",
    },
    {
      name: "siteTitleOnBlack",
      selector: "header .site-title",
      bg: [0, 0, 0],
      mode: "difference",
    },
    {
      name: "dragHintOnWhite",
      selector: "#drag-hint",
      bg: [255, 255, 255],
      mode: "difference",
    },
    {
      name: "dragHintOnBlack",
      selector: "#drag-hint",
      bg: [0, 0, 0],
      mode: "difference",
    },
    {
      name: "fallbackJapanese",
      selector: "#scene-fallback p:first-child",
      bg: [255, 255, 255],
    },
    {
      name: "fallbackEnglish",
      selector: "#scene-fallback p:last-child",
      bg: [255, 255, 255],
    },
  ],
};

const notFoundTextSpec = {
  fonts: {
    siteTitle: "header .site-title",
    title: ".not-found__title",
    home: ".not-found .link",
  },
  targets: { home: ".not-found .link" },
  contrasts: [
    {
      name: "title",
      selector: ".not-found__title",
      bg: [255, 255, 255],
    },
    { name: "home", selector: ".not-found .link", bg: [255, 255, 255] },
    {
      name: "siteTitleOnWhite",
      selector: "header .site-title",
      bg: [255, 255, 255],
      mode: "difference",
    },
  ],
};

function collectTextMetrics(spec) {
  const parseColor = (value) => {
    const match = /rgba?\(([^)]+)\)/.exec(value || "");
    if (!match) return null;
    const parts = match[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  };
  const luminance = (color) => {
    const channels = color.slice(0, 3).map((value) => {
      const c = value / 255;
      return c <= 0.04045
        ? c / 12.92
        : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return (
      0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
    );
  };
  const contrast = (a, b) => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const blend = (fg, bg, alpha) =>
    [0, 1, 2].map((index) => fg[index] * alpha + bg[index] * (1 - alpha));
  const chainOpacity = (el) => {
    let value = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      value *= parseFloat(getComputedStyle(node).opacity);
    }
    return value;
  };
  const result = { fonts: {}, targets: {}, contrasts: {} };
  for (const [name, selector] of Object.entries(spec.fonts || {})) {
    const el = document.querySelector(selector);
    result.fonts[name] = el
      ? parseFloat(getComputedStyle(el).fontSize)
      : null;
  }
  for (const [name, selector] of Object.entries(spec.targets || {})) {
    const el = document.querySelector(selector);
    const rect = el ? el.getBoundingClientRect() : null;
    result.targets[name] = rect
      ? { width: rect.width, height: rect.height }
      : null;
  }
  for (const sample of spec.contrasts || []) {
    const el = document.querySelector(sample.selector);
    if (!el) {
      result.contrasts[sample.name] = null;
      continue;
    }
    const style = getComputedStyle(el);
    const color = parseColor(style.color);
    const alpha = Math.min(1, color[3] * chainOpacity(el));
    const effective =
      sample.mode === "difference"
        ? [0, 1, 2].map((index) => Math.abs(color[index] - sample.bg[index]))
        : color;
    result.contrasts[sample.name] = {
      ratio: contrast(blend(effective, sample.bg, alpha), sample.bg),
      color: style.color,
      alpha,
      blendMode: style.mixBlendMode,
    };
  }
  return result;
}

function collectHomeStructure() {
  const q = (selector) => document.querySelector(selector);
  const qa = (selector) => [...document.querySelectorAll(selector)];
  const nameOf = (el) => {
    if (!el) return null;
    if (el.getAttribute("aria-label")) return el.getAttribute("aria-label");
    const clone = el.cloneNode(true);
    clone
      .querySelectorAll('[aria-hidden="true"]')
      .forEach((node) => node.remove());
    return clone.textContent.trim().replace(/\s+/g, " ");
  };
  const siteTitle = q("header .site-title");
  const about = q("#about");
  const aboutHeading = q("#about-heading");
  const media = q("#media");
  const look = q("#media-look");
  const lookText = q("#media-look-text");
  const lookStyle = look ? getComputedStyle(look) : null;
  const groups = qa(".media__group");
  const wallImages = qa(".media__piece img");
  const headingStyle = aboutHeading ? getComputedStyle(aboutHeading) : null;
  const headingRect = aboutHeading ? aboutHeading.getBoundingClientRect() : null;
  return {
    h1s: qa("h1").map((el) => el.textContent.trim()),
    headings: qa("h1, h2, h3, h4, h5, h6").map((el) => ({
      tag: el.tagName,
      id: el.id,
      name: nameOf(el),
    })),
    siteTitle: {
      tag: siteTitle ? siteTitle.tagName : null,
      text: siteTitle ? siteTitle.textContent.trim() : null,
      inHeader: siteTitle ? siteTitle.closest("header") !== null : false,
      width: siteTitle ? siteTitle.getBoundingClientRect().width : 0,
    },
    mains: qa("main").length,
    mainHasAbout: qa("main").some((main) => main.contains(about)),
    mainHasMedia: qa("main").some((main) => main.contains(media)),
    about: {
      tag: about ? about.tagName : null,
      labelledBy: about ? about.getAttribute("aria-labelledby") : null,
      nestedMain: about ? about.querySelector("main") !== null : null,
      headingTag: aboutHeading ? aboutHeading.tagName : null,
      headingName: nameOf(aboutHeading),
      headingClass: aboutHeading ? aboutHeading.className : null,
      headingLang: aboutHeading ? aboutHeading.getAttribute("lang") : null,
      headingPosition: headingStyle ? headingStyle.position : null,
      headingOverflow: headingStyle ? headingStyle.overflow : null,
      headingClipPath: headingStyle ? headingStyle.clipPath : null,
      headingSize: headingRect
        ? [headingRect.width, headingRect.height]
        : null,
    },
    media: {
      tag: media ? media.tagName : null,
      labelledBy: media ? media.getAttribute("aria-labelledby") : null,
      ariaLabel: media ? media.getAttribute("aria-label") : null,
      lookTag: look ? look.tagName : null,
      lookName: nameOf(look),
      lookAriaLabel: look ? look.getAttribute("aria-label") : null,
      lookLang: look ? look.getAttribute("lang") : null,
      lookText: lookText ? lookText.textContent : null,
      lookMargin: lookStyle ? lookStyle.margin : null,
      lookWeight: lookStyle ? lookStyle.fontWeight : null,
      lookFontSize: lookStyle ? parseFloat(lookStyle.fontSize) : null,
    },
    groupCount: groups.length,
    groups: groups.map((el) => ({
      className: el.className,
      role: el.getAttribute("role"),
      ariaLabel: el.getAttribute("aria-label"),
    })),
    groupRoleCount: qa('[role="group"]').length,
    wallCount: wallImages.length,
    wallAltValues: [
      ...new Set(wallImages.map((img) => img.getAttribute("alt"))),
    ],
    mediaFigcaptionCount: qa("#media figcaption").length,
  };
}

function collectNoJsDocument() {
  const q = (selector) => document.querySelector(selector);
  const qa = (selector) => [...document.querySelectorAll(selector)];
  const styleOf = (el) => (el ? getComputedStyle(el) : null);
  const rectOf = (el) => {
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
      width: rect.width,
      height: rect.height,
    };
  };
  const scene = q("#scene-spacer");
  const canvas = q("#scene");
  const fallback = q("#scene-fallback");
  const hello = q("#hello");
  const hint = q("#drag-hint");
  const about = q("#about");
  const email = q(".about__links .link");
  const media = q("#media");
  const look = q("#media-look");
  const lookText = q("#media-look-text");
  const groupA = q(".media__group--a");
  const groupB = q(".media__group--b");
  const siteTitle = q("header .site-title");
  const root = document.documentElement;
  const aboutRect = rectOf(about);
  const mediaRect = rectOf(media);
  return {
    noscriptSheet: [...document.styleSheets].some((sheet) =>
      /\/noscript\.css$/.test(sheet.href || ""),
    ),
    sceneDisplay: styleOf(scene) ? styleOf(scene).display : null,
    canvasDisplay: styleOf(canvas) ? styleOf(canvas).display : null,
    fallbackDisplay: styleOf(fallback) ? styleOf(fallback).display : null,
    helloDisplay: styleOf(hello) ? styleOf(hello).display : null,
    hintDisplay: styleOf(hint) ? styleOf(hint).display : null,
    sceneHeight: scene ? scene.getBoundingClientRect().height : null,
    about: {
      top: aboutRect ? aboutRect.top : null,
      height: aboutRect ? aboutRect.height : null,
      visibility: styleOf(about) ? styleOf(about).visibility : null,
      display: styleOf(about) ? styleOf(about).display : null,
      hasReadyClass: root.classList.contains("about-ready"),
    },
    email: {
      text: email ? email.textContent.trim() : null,
      href: email ? email.getAttribute("href") : null,
      rect: rectOf(email),
    },
    media: {
      top: mediaRect ? mediaRect.top : null,
      display: styleOf(media) ? styleOf(media).display : null,
      columnsA: styleOf(groupA) ? styleOf(groupA).columnCount : null,
      columnsB: styleOf(groupB) ? styleOf(groupB).columnCount : null,
      groupDisplayA: styleOf(groupA) ? styleOf(groupA).display : null,
      lookTag: look ? look.tagName : null,
      lookText: lookText ? lookText.textContent : null,
      lookDisplay: styleOf(look) ? styleOf(look).display : null,
      lookVisibility: styleOf(look) ? styleOf(look).visibility : null,
      lookRect: rectOf(look),
    },
    siteTitle: {
      tag: siteTitle ? siteTitle.tagName : null,
      text: siteTitle ? siteTitle.textContent.trim() : null,
    },
    pieces: qa(".media__piece").length,
    wallAltValues: [
      ...new Set(qa(".media__piece img").map((img) => img.getAttribute("alt"))),
    ],
    overflow: {
      documentWidth: root.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      layoutWidth: document.body.getBoundingClientRect().width,
    },
  };
}

function collectFallbackState() {
  const q = (selector) => document.querySelector(selector);
  const styleOf = (el) => (el ? getComputedStyle(el) : null);
  const rectOf = (el) => {
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
      width: rect.width,
      height: rect.height,
    };
  };
  const fallback = q("#scene-fallback");
  const paragraphs = [...document.querySelectorAll("#scene-fallback p")];
  const scene = q("#scene-spacer");
  const canvas = q("#scene");
  const hint = q("#drag-hint");
  const about = q("#about");
  const root = document.documentElement;
  const fallbackRect = rectOf(fallback);
  const sceneRect = rectOf(scene);
  const aboutRect = rectOf(about);
  return {
    rootClass: root.className,
    sceneFailed: root.classList.contains("scene-failed"),
    fallbackHidden: fallback ? fallback.hidden : null,
    fallbackDisplay: styleOf(fallback) ? styleOf(fallback).display : null,
    fallbackVisibility: styleOf(fallback)
      ? styleOf(fallback).visibility
      : null,
    fallbackOpacity: styleOf(fallback) ? styleOf(fallback).opacity : null,
    fallbackRect,
    fallbackText: fallback
      ? fallback.textContent.trim().replace(/\s+/g, " ")
      : null,
    fallbackFontSize: styleOf(fallback)
      ? parseFloat(styleOf(fallback).fontSize)
      : null,
    paragraphRects: paragraphs.map(rectOf),
    paragraphTexts: paragraphs.map((p) =>
      p.textContent.trim().replace(/\s+/g, " "),
    ),
    sceneHeight: sceneRect ? sceneRect.height : null,
    sceneDisplay: styleOf(scene) ? styleOf(scene).display : null,
    canvasDisplay: styleOf(canvas) ? styleOf(canvas).display : null,
    hintHidden: hint ? hint.hidden : null,
    hintDisplay: styleOf(hint) ? styleOf(hint).display : null,
    aboutDocumentTop: aboutRect ? window.scrollY + aboutRect.top : null,
    mediaDocumentTop: q("#media")
      ? window.scrollY + rectOf(q("#media")).top
      : null,
    innerHeight: window.innerHeight,
    innerWidth: window.innerWidth,
    layoutWidth: document.body.getBoundingClientRect().width,
    scrollWidth: root.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  };
}

async function activeLinkState(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      tag: el.tagName,
      text: el.textContent.trim(),
      className: el.className,
      href: el.getAttribute("href"),
      focusVisible: el.matches(":focus-visible"),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineOffset: style.outlineOffset,
      outlineColor: style.outlineColor,
      width: rect.width,
      height: rect.height,
    };
  });
}

function focusOutlineOk(state) {
  return (
    state !== null &&
    state.focusVisible === true &&
    state.outlineStyle === "solid" &&
    parseFloat(state.outlineWidth) >= 2 &&
    parseFloat(state.outlineOffset) >= 3
  );
}

function smallTextOk(fonts) {
  return Object.values(fonts).every(
    (size) => typeof size === "number" && size >= 12,
  );
}

function targetsOk(targets) {
  return Object.values(targets).every(
    (target) =>
      target !== null &&
      target.width >= 24 &&
      target.height >= 24,
  );
}

function contrastsOk(contrasts) {
  return Object.values(contrasts).every(
    (entry) => entry !== null && entry.ratio >= 4.5,
  );
}

async function scrollPageToBottom(page, height) {
  const targetY = await page.evaluate(() =>
    Math.max(
      0,
      Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
      ) - window.innerHeight,
    ),
  );
  const startY = await page.evaluate(() => window.scrollY);
  const step = Math.max(200, Math.round(height * 0.7));
  for (let top = startY + step; top < targetY; top += step) {
    await page.evaluate(
      (value) => window.scrollTo({ top: value, left: 0, behavior: "instant" }),
      top,
    );
    await page.waitForTimeout(100);
  }
  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      left: 0,
      behavior: "instant",
    }),
  );
}

async function checkHomeAccessibility(context, origin, label, width, height) {
  const page = await context.newPage();
  const diagnostics = attachDiagnostics(page);
  try {
    const response = await page.goto(origin + "/", { waitUntil: "load" });
    check(
      `${label}: accessibility home responds with 200`,
      response !== null && response.status() === 200,
      response === null ? null : response.status(),
    );
    await waitFor(
      page,
      () => {
        const fallback = document.getElementById("scene-fallback");
        const hint = document.getElementById("drag-hint");
        return (fallback && !fallback.hidden) || (hint && !hint.hidden);
      },
      null,
      10000,
    );
    const structure = await page.evaluate(collectHomeStructure);
    const metrics = await page.evaluate(collectTextMetrics, homeTextSpec);
    const headings = structure.headings;

    check(
      `${label}: home has one h1 naming the site in the header`,
      structure.h1s.length === 1 &&
        structure.h1s[0] === "Yuma Tanemura" &&
        structure.siteTitle.tag === "H1" &&
        structure.siteTitle.inHeader === true &&
        structure.siteTitle.width > 0,
      structure.siteTitle,
    );
    check(
      `${label}: headings are the site h1 and h2 About and Look.`,
      headings.length === 3 &&
        headings[0].tag === "H1" &&
        headings[0].name === "Yuma Tanemura" &&
        headings[1].tag === "H2" &&
        headings[1].name === "About" &&
        headings[2].tag === "H2" &&
        headings[2].name === "Look.",
      headings,
    );
    check(
      `${label}: one main landmark wraps About and Media`,
      structure.mains === 1 &&
        structure.mainHasAbout === true &&
        structure.mainHasMedia === true &&
        structure.about.nestedMain === false,
      {
        mains: structure.mains,
        about: structure.mainHasAbout,
        media: structure.mainHasMedia,
        nestedMain: structure.about.nestedMain,
      },
    );
    check(
      `${label}: About is a labelled section with a visually hidden h2`,
      structure.about.tag === "SECTION" &&
        structure.about.labelledBy === "about-heading" &&
        structure.about.headingTag === "H2" &&
        structure.about.headingName === "About" &&
        /\bvisually-hidden\b/.test(structure.about.headingClass) &&
        structure.about.headingLang === "en" &&
        structure.about.headingPosition === "absolute" &&
        structure.about.headingOverflow === "hidden" &&
        structure.about.headingClipPath !== "none" &&
        structure.about.headingSize[0] <= 1 &&
        structure.about.headingSize[1] <= 1,
      structure.about,
    );
    check(
      `${label}: Media is labelled by the Look. h2`,
      structure.media.tag === "SECTION" &&
        structure.media.labelledBy === "media-look" &&
        structure.media.ariaLabel === null &&
        structure.media.lookTag === "H2" &&
        structure.media.lookName === "Look." &&
        structure.media.lookAriaLabel === null &&
        structure.media.lookLang === "en" &&
        ["", "Look."].includes(structure.media.lookText) &&
        structure.media.lookMargin === "0px" &&
        structure.media.lookWeight === "400" &&
        structure.media.lookFontSize >= 22,
      structure.media,
    );
    check(
      `${label}: media groups keep layout classes without group labels`,
      structure.groupCount === 2 &&
        structure.groupRoleCount === 0 &&
        structure.groups.every(
          (group) =>
            /\bmedia__group--[ab]\b/.test(group.className) &&
            group.role === null &&
            group.ariaLabel === null,
        ),
      structure.groups,
    );
    check(
      `${label}: wall images keep empty alt and no captions`,
      structure.wallCount === 36 &&
        structure.wallAltValues.length === 1 &&
        structure.wallAltValues[0] === "" &&
        structure.mediaFigcaptionCount === 0,
      {
        count: structure.wallCount,
        alts: structure.wallAltValues,
        captions: structure.mediaFigcaptionCount,
      },
    );
    check(
      `${label}: small text is at least 12px`,
      smallTextOk(metrics.fonts),
      metrics.fonts,
    );
    check(
      `${label}: link tap targets are at least 24px square`,
      targetsOk(metrics.targets),
      metrics.targets,
    );
    check(
      `${label}: key text meets 4.5:1 contrast on its backdrop`,
      contrastsOk(metrics.contrasts),
      metrics.contrasts,
    );
    const hint = metrics.contrasts.dragHintOnWhite;
    check(
      `${label}: scroll hint uses difference blending with readable extremes`,
      hint !== null &&
        hint.blendMode === "difference" &&
        hint.color === "rgb(255, 255, 255)" &&
        hint.alpha >= 0.6,
      hint,
    );

    await page.evaluate(() => {
      const about = document.getElementById("about");
      const top = window.scrollY + about.getBoundingClientRect().top;
      window.scrollTo({
        top: Math.max(0, top - window.innerHeight * 0.1),
        left: 0,
        behavior: "instant",
      });
    });
    const aboutVisible = await waitFor(
      page,
      () => {
        const about = document.getElementById("about");
        return (
          about !== null &&
          getComputedStyle(about).visibility === "visible"
        );
      },
      null,
      4000,
    );
    await page.evaluate(() => {
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
    });
    await page.keyboard.press("Tab");
    const emailFocus = await activeLinkState(page);
    check(
      `${label}: About email link is keyboard focusable with a 2px outline`,
      aboutVisible === true &&
        emailFocus !== null &&
        emailFocus.text === "hello@yumatanemura.com" &&
        emailFocus.href === "mailto:hello@yumatanemura.com" &&
        focusOutlineOk(emailFocus) &&
        emailFocus.width >= 24 &&
        emailFocus.height >= 24,
      { aboutVisible, emailFocus },
    );
    await page.keyboard.press("Tab");
    const repoFocus = await activeLinkState(page);
    check(
      `${label}: footer link is keyboard focusable with a 2px outline`,
      repoFocus !== null &&
        repoFocus.text === "GitHub" &&
        repoFocus.href ===
          "https://github.com/uma-moebius/yumatanemura.com" &&
        focusOutlineOk(repoFocus) &&
        repoFocus.width >= 24 &&
        repoFocus.height >= 24,
      repoFocus,
    );

    const violations = await readCspViolations(page);
    check(
      `${label}: accessibility page raises no CSP violations`,
      violations.length === 0,
      violations,
    );
    check(
      `${label}: accessibility page has no page errors`,
      diagnostics.pageErrors.length === 0,
      diagnostics.pageErrors,
    );
    check(
      `${label}: accessibility page has no console errors`,
      diagnostics.consoleErrors.length === 0,
      diagnostics.consoleErrors,
    );
    check(
      `${label}: accessibility page has no failed requests`,
      diagnostics.requestFailures.length === 0,
      diagnostics.requestFailures,
    );
    check(
      `${label}: accessibility page has no unexpected HTTP error responses`,
      diagnostics.httpErrors.length === 0,
      diagnostics.httpErrors,
    );
  } finally {
    await page.close().catch(() => {});
  }
}

async function checkNoJavaScript(browser, origin, label, width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    javaScriptEnabled: false,
  });
  const noJsLabel = `${label} no-js`;
  try {
    await installMediaRoute(context);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    const diagnostics = attachDiagnostics(page);
    const response = await page.goto(origin + "/", { waitUntil: "load" });
    check(
      `${noJsLabel}: home responds with 200`,
      response !== null && response.status() === 200,
      response === null ? null : response.status(),
    );
    const state = await page.evaluate(collectNoJsDocument);
    const metrics = await page.evaluate(collectTextMetrics, homeTextSpec);

    check(
      `${noJsLabel}: noscript stylesheet hides the scene layers`,
      state.noscriptSheet === true &&
        [
          state.sceneDisplay,
          state.canvasDisplay,
          state.fallbackDisplay,
          state.helloDisplay,
          state.hintDisplay,
        ].every((value) => value === "none") &&
        state.sceneHeight === 0,
      {
        sheet: state.noscriptSheet,
        scene: state.sceneDisplay,
        canvas: state.canvasDisplay,
        fallback: state.fallbackDisplay,
        hello: state.helloDisplay,
        hint: state.hintDisplay,
        height: state.sceneHeight,
      },
    );
    check(
      `${noJsLabel}: page opens directly on the About section`,
      state.about.top !== null &&
        state.about.top <= 8 &&
        state.about.height >= height * 0.9 &&
        state.about.visibility === "visible" &&
        state.about.display !== "none" &&
        state.about.hasReadyClass === false,
      state.about,
    );
    check(
      `${noJsLabel}: site title stays a visible h1`,
      state.siteTitle.tag === "H1" &&
        state.siteTitle.text === "Yuma Tanemura",
      state.siteTitle,
    );
    check(
      `${noJsLabel}: About email link is visible and reachable`,
      state.email.text === "hello@yumatanemura.com" &&
        state.email.href === "mailto:hello@yumatanemura.com" &&
        state.email.rect !== null &&
        state.email.rect.width >= 24 &&
        state.email.rect.height >= 24 &&
        state.email.rect.top >= 0 &&
        state.email.rect.bottom <= height,
      state.email,
    );
    check(
      `${noJsLabel}: Media keeps its column layout and Look. heading`,
      state.media.display !== "none" &&
        state.media.lookTag === "H2" &&
        state.media.lookText === "Look." &&
        state.media.lookDisplay !== "none" &&
        state.media.lookVisibility === "visible" &&
        state.media.lookRect !== null &&
        state.media.lookRect.width > 0 &&
        state.media.lookRect.height > 0 &&
        state.media.groupDisplayA !== "none" &&
        Number(state.media.columnsA) === (width > 760 ? 7 : 4) &&
        Number(state.media.columnsB) === (width > 760 ? 7 : 4) &&
        state.pieces === 36 &&
        state.wallAltValues.length === 1 &&
        state.wallAltValues[0] === "",
      state.media,
    );
    check(
      `${noJsLabel}: page has no horizontal overflow`,
      state.overflow.documentWidth <= state.overflow.layoutWidth &&
        state.overflow.bodyWidth <= state.overflow.layoutWidth,
      state.overflow,
    );
    check(
      `${noJsLabel}: small text is at least 12px`,
      smallTextOk(metrics.fonts),
      metrics.fonts,
    );
    check(
      `${noJsLabel}: link tap targets are at least 24px square`,
      targetsOk(metrics.targets),
      metrics.targets,
    );
    check(
      `${noJsLabel}: key text meets 4.5:1 contrast on its backdrop`,
      contrastsOk(metrics.contrasts),
      metrics.contrasts,
    );

    await page.evaluate(() => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        left: 0,
        behavior: "instant",
      });
    });
    const footer = await page.evaluate(() => {
      const copyright = document.querySelector(".footer__copyright");
      const repo = document.querySelector(".footer__repo .link");
      const root = document.documentElement;
      const visible = (el) => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top < window.innerHeight &&
          rect.bottom > 0 &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          style.opacity !== "0"
        );
      };
      return {
        copyrightText: copyright ? copyright.textContent.trim() : null,
        copyrightVisible: visible(copyright),
        repoText: repo ? repo.textContent.trim() : null,
        repoHref: repo ? repo.getAttribute("href") : null,
        repoVisible: visible(repo),
        scrollY: window.scrollY,
        documentWidth: root.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        layoutWidth: document.body.getBoundingClientRect().width,
      };
    });
    check(
      `${noJsLabel}: footer is reachable at the bottom of the page`,
      footer.scrollY > 0 &&
        footer.copyrightVisible === true &&
        footer.copyrightText === "© 2026 Yuma Tanemura" &&
        footer.repoVisible === true &&
        footer.repoText === "GitHub" &&
        footer.repoHref ===
          "https://github.com/uma-moebius/yumatanemura.com",
      footer,
    );
    check(
      `${noJsLabel}: scrolled page has no horizontal overflow`,
      footer.documentWidth <= footer.layoutWidth &&
        footer.bodyWidth <= footer.layoutWidth,
      footer,
    );
    check(
      `${noJsLabel}: home page has no page errors`,
      diagnostics.pageErrors.length === 0,
      diagnostics.pageErrors,
    );
    check(
      `${noJsLabel}: home page has no console errors`,
      diagnostics.consoleErrors.length === 0,
      diagnostics.consoleErrors,
    );
    check(
      `${noJsLabel}: home page has no failed requests`,
      diagnostics.requestFailures.length === 0,
      diagnostics.requestFailures,
    );
    check(
      `${noJsLabel}: home page has no unexpected HTTP error responses`,
      diagnostics.httpErrors.length === 0,
      diagnostics.httpErrors,
    );
  } finally {
    await context.close().catch(() => {});
  }
}

async function checkWebGLFailure(browser, origin, label, width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const webglLabel = `${label} WebGL-failure`;
  try {
    await context.addInitScript(installCspCollector);
    await context.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === "webgl2" && this.id === "scene") return null;
        return original.call(this, type, ...args);
      };
    });
    await installMediaRoute(context);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    const diagnostics = attachDiagnostics(page);
    const response = await page.goto(origin + "/", { waitUntil: "load" });
    check(
      `${webglLabel}: home responds with 200`,
      response !== null && response.status() === 200,
      response === null ? null : response.status(),
    );
    const shown = await waitFor(
      page,
      () => {
        const fallback = document.getElementById("scene-fallback");
        return fallback !== null && fallback.hidden === false;
      },
      null,
      10000,
    );
    const state = await page.evaluate(collectFallbackState);
    const metrics = await page.evaluate(collectTextMetrics, homeTextSpec);
    const [first, second] = state.paragraphRects || [null, null];
    const fallbackCenter = state.fallbackRect
      ? state.fallbackRect.left + state.fallbackRect.width / 2
      : null;
    const stacked = Boolean(first && second && first.bottom <= second.top + 1);
    const gap = stacked ? second.top - first.bottom : null;
    const centerOffset =
      first && second
        ? Math.abs((first.top + second.bottom) / 2 - state.innerHeight / 2)
        : null;
    const horizontalOffsets = [first, second].map((rect) =>
      rect && fallbackCenter !== null
        ? Math.abs((rect.left + rect.right) / 2 - fallbackCenter)
        : null,
    );

    check(
      `${webglLabel}: fallback is shown as a readable status message`,
      shown === true &&
        state.sceneFailed === true &&
        state.rootClass.split(/\s+/).includes("scene-failed") &&
        state.fallbackHidden === false &&
        state.fallbackDisplay === "flex" &&
        state.fallbackVisibility === "visible" &&
        state.fallbackText.includes("このシーンを表示できませんでした。") &&
        state.fallbackText.includes("This scene could not be displayed.") &&
        state.fallbackFontSize >= 12 &&
        state.fallbackRect !== null &&
        state.fallbackRect.width >= state.layoutWidth - 1 &&
        state.fallbackRect.height >= state.innerHeight - 1,
      { shown, ...state },
    );
    check(
      `${webglLabel}: fallback paragraphs stack centered with sensible spacing`,
      first !== null &&
        second !== null &&
        stacked === true &&
        gap !== null &&
        gap >= 0 &&
        gap <= 40 &&
        horizontalOffsets.every(
          (offset) => offset !== null && offset <= 1,
        ) &&
        centerOffset !== null &&
        centerOffset <= 30 &&
        first.top > state.innerHeight * 0.2 &&
        second.bottom < state.innerHeight * 0.8,
      {
        first,
        second,
        gap,
        horizontalOffsets,
        centerOffset,
        innerHeight: state.innerHeight,
      },
    );
    check(
      `${webglLabel}: failed scene keeps one viewport before About`,
      Math.abs(state.sceneHeight - state.innerHeight) <= 2 &&
        state.sceneHeight <= state.innerHeight * 1.1 &&
        state.aboutDocumentTop !== null &&
        Math.abs(state.aboutDocumentTop - state.innerHeight) <= 2 &&
        state.canvasDisplay === "none" &&
        (state.hintHidden === true || state.hintDisplay === "none"),
      {
        sceneHeight: state.sceneHeight,
        aboutTop: state.aboutDocumentTop,
        innerHeight: state.innerHeight,
        canvas: state.canvasDisplay,
        hintHidden: state.hintHidden,
        hintDisplay: state.hintDisplay,
      },
    );
    check(
      `${webglLabel}: no horizontal overflow before scrolling`,
      state.scrollWidth <= state.layoutWidth &&
        state.bodyScrollWidth <= state.layoutWidth,
      state,
    );
    check(
      `${webglLabel}: small text is at least 12px`,
      smallTextOk(metrics.fonts),
      metrics.fonts,
    );
    check(
      `${webglLabel}: key text meets 4.5:1 contrast on its backdrop`,
      contrastsOk(metrics.contrasts),
      metrics.contrasts,
    );

    await page.evaluate(() => {
      const about = document.getElementById("about");
      window.scrollTo({
        top: window.scrollY + about.getBoundingClientRect().top,
        left: 0,
        behavior: "instant",
      });
    });
    const aboutReachable = await waitFor(
      page,
      () => {
        const about = document.getElementById("about");
        if (!about) return false;
        const rect = about.getBoundingClientRect();
        return (
          rect.top <= 2 &&
          rect.bottom >= window.innerHeight - 2 &&
          getComputedStyle(about).visibility === "visible"
        );
      },
      null,
      5000,
    );
    const aboutEmail = await page.evaluate(() => {
      const email = document.querySelector(".about__links .link");
      if (!email) return null;
      const rect = email.getBoundingClientRect();
      const style = getComputedStyle(email);
      return {
        text: email.textContent.trim(),
        width: rect.width,
        height: rect.height,
        visible:
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          style.opacity !== "0" &&
          rect.width > 0 &&
          rect.height > 0,
      };
    });
    check(
      `${webglLabel}: About is reachable after the fallback`,
      aboutReachable === true &&
        aboutEmail !== null &&
        aboutEmail.text === "hello@yumatanemura.com" &&
        aboutEmail.visible === true &&
        aboutEmail.width >= 24 &&
        aboutEmail.height >= 24,
      { aboutReachable, aboutEmail },
    );

    await page.evaluate(() =>
      document.getElementById("media").scrollIntoView({
        behavior: "instant",
        block: "start",
      }),
    );
    const wallPacked = await waitFor(
      page,
      () => document.querySelector(".media__wall--packed") !== null,
      null,
      10000,
    );
    const lookTyped = await waitFor(
      page,
      () => {
        const text = document.getElementById("media-look-text");
        return text !== null && text.textContent === "Look.";
      },
      null,
      5000,
    );
    const mediaState = await page.evaluate(() => {
      const look = document.getElementById("media-look");
      const rect = look ? look.getBoundingClientRect() : null;
      const style = look ? getComputedStyle(look) : null;
      const root = document.documentElement;
      return {
        lookTag: look ? look.tagName : null,
        lookVisible:
          rect !== null &&
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top >= 0 &&
          rect.bottom <= window.innerHeight &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          style.opacity !== "0",
        pieces: document.querySelectorAll(".media__piece").length,
        documentWidth: root.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        layoutWidth: document.body.getBoundingClientRect().width,
      };
    });
    check(
      `${webglLabel}: Media is reachable and keeps its Look. heading`,
      wallPacked === true &&
        lookTyped === true &&
        mediaState.lookTag === "H2" &&
        mediaState.lookVisible === true &&
        mediaState.pieces === 36 &&
        mediaState.documentWidth <= mediaState.layoutWidth &&
        mediaState.bodyWidth <= mediaState.layoutWidth,
      { wallPacked, lookTyped, mediaState },
    );

    await scrollPageToBottom(page, height);
    const finalState = await page.evaluate(() => {
      const root = document.documentElement;
      const visible = (el) => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top < window.innerHeight &&
          rect.bottom > 0 &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          style.opacity !== "0"
        );
      };
      const copyright = document.querySelector(".footer__copyright");
      const repo = document.querySelector(".footer__repo .link");
      return {
        copyrightVisible: visible(copyright),
        copyrightText: copyright ? copyright.textContent.trim() : null,
        repoVisible: visible(repo),
        repoText: repo ? repo.textContent.trim() : null,
        repoHref: repo ? repo.getAttribute("href") : null,
        wallPacked: document.querySelector(".media__wall--packed") !== null,
        sceneFailed: root.classList.contains("scene-failed"),
        documentWidth: root.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        layoutWidth: document.body.getBoundingClientRect().width,
      };
    });
    check(
      `${webglLabel}: footer and media wall are reachable at the bottom`,
      finalState.wallPacked === true &&
        finalState.copyrightVisible === true &&
        finalState.copyrightText === "© 2026 Yuma Tanemura" &&
        finalState.repoVisible === true &&
        finalState.repoText === "GitHub" &&
        finalState.repoHref ===
          "https://github.com/uma-moebius/yumatanemura.com" &&
        finalState.sceneFailed === true &&
        finalState.documentWidth <= finalState.layoutWidth &&
        finalState.bodyWidth <= finalState.layoutWidth,
      finalState,
    );

    const violations = await readCspViolations(page);
    check(
      `${webglLabel}: home page raises no CSP violations`,
      violations.length === 0,
      violations,
    );
    check(
      `${webglLabel}: home page has no page errors`,
      diagnostics.pageErrors.length === 0,
      diagnostics.pageErrors,
    );
    check(
      `${webglLabel}: home page has no console errors`,
      diagnostics.consoleErrors.length === 0,
      diagnostics.consoleErrors,
    );
    check(
      `${webglLabel}: home page has no failed requests`,
      diagnostics.requestFailures.length === 0,
      diagnostics.requestFailures,
    );
    check(
      `${webglLabel}: home page has no unexpected HTTP error responses`,
      diagnostics.httpErrors.length === 0,
      diagnostics.httpErrors,
    );
  } finally {
    await context.close().catch(() => {});
  }
}

async function checkHome(page, origin, label, width, height) {
  const diagnostics = attachDiagnostics(page);
  const response = await page.goto(origin + "/", { waitUntil: "load" });
  check(
    `${label}: home responds with 200`,
    response !== null && response.status() === 200,
    response === null ? null : response.status(),
  );
  const homeCsp =
    response === null
      ? null
      : response.headers()["content-security-policy"];
  check(
    `${label}: home response carries the global CSP header`,
    homeCsp === GLOBAL_HEADERS["content-security-policy"],
    homeCsp,
  );

  await waitFor(
    page,
    () => {
      const fallback = document.getElementById("scene-fallback");
      const hint = document.getElementById("drag-hint");
      return (
        (fallback && !fallback.hidden) || (hint && !hint.hidden)
      );
    },
    null,
    10000,
  );

  const scene = await page.evaluate(() => {
    const canvas = document.getElementById("scene");
    const fallback = document.getElementById("scene-fallback");
    const hint = document.getElementById("drag-hint");
    const canvasRect = canvas ? canvas.getBoundingClientRect() : null;
    const canvasStyle = canvas ? getComputedStyle(canvas) : null;
    const hintRect = hint ? hint.getBoundingClientRect() : null;
    const hintStyle = hint ? getComputedStyle(hint) : null;
    const layoutWidth = document.body.getBoundingClientRect().width;
    let gl = null;
    let glError = null;
    try {
      gl = canvas ? canvas.getContext("webgl2") : null;
    } catch (error) {
      glError = String(error);
    }
    return {
      fallbackHidden:
        fallback !== null &&
        fallback.hidden &&
        getComputedStyle(fallback).display === "none",
      fallbackText: fallback
        ? fallback.textContent.trim().replace(/\s+/g, " ")
        : null,
      hasContext: gl !== null,
      contextLost: gl ? gl.isContextLost() : null,
      glError: gl ? gl.getError() : glError,
      drawingBuffer: gl
        ? [gl.drawingBufferWidth, gl.drawingBufferHeight]
        : null,
      canvasVisible:
        canvas !== null &&
        canvasRect.width > 0 &&
        canvasRect.height > 0 &&
        canvasStyle.display !== "none" &&
        canvasStyle.visibility !== "hidden" &&
        canvasStyle.opacity !== "0",
      canvasSize: canvasRect ? [canvasRect.width, canvasRect.height] : null,
      hintHidden: hint ? hint.hidden : null,
      hintVisible:
        hint !== null &&
        hint.hidden === false &&
        hintRect.width > 0 &&
        hintRect.height > 0 &&
        hintStyle.display !== "none" &&
        hintStyle.visibility !== "hidden" &&
        hintStyle.opacity !== "0",
      hintText: hint ? hint.textContent.trim() : null,
      hintTextTransform: hintStyle ? hintStyle.textTransform : null,
      hintCenterOffset:
        hintRect !== null
          ? Math.abs(
              hintRect.left +
                hintRect.width / 2 -
                layoutWidth / 2,
            )
          : null,
      hintBottomGap:
        hintRect !== null ? window.innerHeight - hintRect.bottom : null,
      scrollbar: (() => {
        const root = document.documentElement;
        const style = getComputedStyle(root);
        const declared = {};
        for (const sheet of document.styleSheets) {
          if (!sheet.href || !/\/style\.css$/.test(sheet.href)) continue;
          for (const rule of sheet.cssRules) {
            if (rule.selectorText === "html" && rule.style) {
              for (const name of [
                "scrollbar-width",
                "scrollbar-color",
                "scrollbar-gutter",
                "scroll-behavior",
              ]) {
                const value = rule.style.getPropertyValue(name);
                if (value) declared[name] = value;
              }
            }
            const pseudo = rule.selectorText || "";
            if (pseudo === "html::-webkit-scrollbar" && rule.style) {
              declared.webkitWidth = rule.style.getPropertyValue("width");
              declared.webkitHeight = rule.style.getPropertyValue("height");
            } else if (
              pseudo === "html::-webkit-scrollbar-track" &&
              rule.style
            ) {
              // Chromium serializes `background: transparent` as `none`.
              declared.webkitTrack = rule.style.getPropertyValue("background");
              if (declared.webkitTrack === "none") {
                declared.webkitTrack = rule.style.backgroundColor;
              }
            } else if (
              pseudo === "html::-webkit-scrollbar-thumb" &&
              rule.style
            ) {
              declared.webkitThumb = rule.style.getPropertyValue("background");
            } else if (
              pseudo === "html::-webkit-scrollbar-thumb:hover" &&
              rule.style
            ) {
              declared.webkitThumbHover =
                rule.style.getPropertyValue("background");
            }
          }
        }
        // Headless Firefox registers an agent sheet with
        // scrollbar-width: none !important, which overrides page styles.
        const probe = document.createElement("div");
        probe.style.setProperty("scrollbar-width", "auto", "important");
        root.appendChild(probe);
        const widthForcedNone =
          getComputedStyle(probe).scrollbarWidth === "none";
        probe.remove();
        return {
          width: style.scrollbarWidth,
          color: style.scrollbarColor,
          gutter: style.scrollbarGutter,
          behavior: style.scrollBehavior,
          widthForcedNone,
          declared,
          innerWidth: window.innerWidth,
          layoutWidth,
          documentWidth: root.scrollWidth,
          bodyWidth: document.body.scrollWidth,
        };
      })(),
      cornerCount: document.querySelectorAll(".corner").length,
    };
  });

  check(
    `${label}: WebGL2 scene renders without fallback`,
    scene.fallbackHidden === true &&
      scene.hasContext === true &&
      scene.contextLost === false &&
      (scene.glError === null || scene.glError === 0) &&
      scene.canvasVisible === true &&
      Array.isArray(scene.drawingBuffer) &&
      scene.drawingBuffer[0] > 0 &&
      scene.drawingBuffer[1] > 0,
    scene,
  );
  check(
    `${label}: scroll hint is visible before scrolling`,
    scene.hintHidden === false && scene.hintVisible === true,
    {
      hidden: scene.hintHidden,
      visible: scene.hintVisible,
      canvasSize: scene.canvasSize,
    },
  );
  check(
    `${label}: scroll hint reads Scroll. at bottom center`,
    scene.hintText === "Scroll." &&
      scene.hintTextTransform === "uppercase" &&
      scene.hintCenterOffset !== null &&
      scene.hintCenterOffset <= 1 &&
      scene.hintBottomGap > 0 &&
      scene.hintBottomGap <= 60,
    {
      text: scene.hintText,
      transform: scene.hintTextTransform,
      centerOffset: scene.hintCenterOffset,
      bottomGap: scene.hintBottomGap,
    },
  );
  const scrollbarColor = String(scene.scrollbar.color || "").replace(
    /\s+/g,
    " ",
  );
  const declaredColor = String(
    scene.scrollbar.declared["scrollbar-color"] || "",
  ).replace(/\s+/g, " ");
  const hasInkThumb = (value) => value.includes("rgba(18, 18, 22, 0.35)");
  const hasTransparentTrack = (value) =>
    value.includes("transparent") || value.includes("rgba(0, 0, 0, 0)");
  check(
    `${label}: thin ink scrollbar is declared with a webkit fallback`,
    scene.scrollbar.declared["scrollbar-width"] === "thin" &&
      hasInkThumb(declaredColor) &&
      hasTransparentTrack(declaredColor) &&
      scene.scrollbar.declared["scrollbar-gutter"] === "stable" &&
      scene.scrollbar.declared["scroll-behavior"] === "smooth" &&
      scene.scrollbar.declared.webkitWidth === "6px" &&
      scene.scrollbar.declared.webkitHeight === "6px" &&
      scene.scrollbar.declared.webkitTrack === "transparent" &&
      hasInkThumb(String(scene.scrollbar.declared.webkitThumb || "")) &&
      String(scene.scrollbar.declared.webkitThumbHover || "").includes(
        "rgba(18, 18, 22, 0.55)",
      ),
    scene.scrollbar.declared,
  );
  check(
    `${label}: computed scrollbar is thin and ink colored`,
    (scene.scrollbar.widthForcedNone
      ? scene.scrollbar.width === "none"
      : scene.scrollbar.width === "thin") &&
      hasInkThumb(scrollbarColor) &&
      hasTransparentTrack(scrollbarColor) &&
      scene.scrollbar.gutter === "stable" &&
      scene.scrollbar.behavior === "smooth",
    scene.scrollbar,
  );
  check(
    `${label}: scrollbar causes no horizontal overflow before scrolling`,
    scene.scrollbar.documentWidth <= scene.scrollbar.layoutWidth &&
      scene.scrollbar.bodyWidth <= scene.scrollbar.layoutWidth,
    scene.scrollbar,
  );
  check(
    `${label}: no corner elements exist`,
    scene.cornerCount === 0,
    scene.cornerCount,
  );

  const siteTitle = page.locator("header .site-title");
  const siteTitleText = await siteTitle.textContent();
  check(
    `${label}: site title is visible`,
    (await siteTitle.isVisible()) &&
      siteTitleText.trim() === "Yuma Tanemura",
    siteTitleText,
  );

  const helloTarget = await page.evaluate(() => {
    const media = document.getElementById("media");
    const mediaTop = media.getBoundingClientRect().top;
    return window.scrollY + mediaTop - window.innerHeight * 0.2;
  });
  await page.evaluate(
    (top) => window.scrollTo({ top, left: 0, behavior: "instant" }),
    helloTarget,
  );
  const helloMaskSet = await waitFor(
    page,
    () => {
      const hello = document.getElementById("hello");
      const line = document.querySelector(".hello__line");
      const text = document.getElementById("hello-text");
      if (!hello || !line || !text) return false;
      const style = getComputedStyle(line);
      const mask =
        line.style.maskImage ||
        line.style.webkitMaskImage ||
        style.maskImage ||
        style.webkitMaskImage ||
        "";
      return (
        hello.hidden === false &&
        text.textContent === "Hello." &&
        mask.includes("data:image/svg+xml")
      );
    },
    null,
    10000,
  );
  const helloState = await page.evaluate(() => {
    const hello = document.getElementById("hello");
    const line = document.querySelector(".hello__line");
    const text = document.getElementById("hello-text");
    const style = getComputedStyle(line);
    const mask =
      line.style.maskImage ||
      line.style.webkitMaskImage ||
      style.maskImage ||
      style.webkitMaskImage ||
      "";
    return {
      hidden: hello.hidden,
      text: text.textContent,
      maskStart: mask.slice(0, 80),
      scrollY: window.scrollY,
      mediaTop: document
        .getElementById("media")
        .getBoundingClientRect().top,
    };
  });
  const helloViolations = await readCspViolations(page);
  check(
    `${label}: Hello exit shows the data: mask`,
    helloMaskSet === true &&
      helloState.hidden === false &&
      helloState.text === "Hello." &&
      helloState.maskStart.includes("data:image/svg+xml"),
    helloState,
  );
  check(
    `${label}: Hello data: mask raises no CSP violations`,
    helloViolations.length === 0,
    helloViolations,
  );

  await page.evaluate(() =>
    document
      .getElementById("media")
      .scrollIntoView({ behavior: "instant", block: "start" }),
  );
  const wallPacked = await waitFor(
    page,
    () => document.querySelector(".media__wall--packed") !== null,
    null,
    10000,
  );

  const targetY = await page.evaluate(() =>
    Math.max(
      0,
      Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
      ) - window.innerHeight,
    ),
  );
  const startY = await page.evaluate(() => window.scrollY);
  const step = Math.max(200, Math.round(height * 0.7));
  for (let top = startY + step; top < targetY; top += step) {
    await page.evaluate(
      (value) => window.scrollTo({ top: value, left: 0, behavior: "instant" }),
      top,
    );
    await page.waitForTimeout(120);
  }
  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      left: 0,
      behavior: "instant",
    }),
  );

  const wallLoaded = await waitFor(
    page,
    () => {
      const images = [...document.querySelectorAll(".media__piece img")];
      return (
        images.length === 36 &&
        images.every((img) => img.complete && img.naturalWidth > 0)
      );
    },
    null,
    30000,
  );
  const lookTyped = await waitFor(
    page,
    () => {
      const text = document.getElementById("media-look-text");
      return text !== null && text.textContent === "Look.";
    },
    null,
    3000,
  );

  const mediaState = await page.evaluate(() => {
    const pieces = [...document.querySelectorAll(".media__piece")];
    const images = [...document.querySelectorAll(".media__piece img")];
    const pending = images
      .filter((img) => !img.complete || img.naturalWidth <= 0)
      .map((img) => ({
        src: img.getAttribute("src"),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }));
    const badAttributes = images
      .filter(
        (img) =>
          img.getAttribute("loading") !== "lazy" ||
          img.getAttribute("decoding") !== "async",
      )
      .map((img) => ({
        src: img.getAttribute("src"),
        loading: img.getAttribute("loading"),
        decoding: img.getAttribute("decoding"),
      }));
    const doc = document.documentElement;
    const footer = document.querySelector("footer");
    const copyright = document.querySelector("footer .footer__copyright");
    const repo = document.querySelector("footer .footer__repo a");
    const inViewport = (element) => {
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.top < window.innerHeight &&
        rect.bottom > 0 &&
        rect.left < window.innerWidth &&
        rect.right > 0 &&
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        style.opacity !== "0"
      );
    };
    const footerRect = footer ? footer.getBoundingClientRect() : null;
    return {
      wallPacked: document.querySelector(".media__wall--packed") !== null,
      pieces: pieces.length,
      groupA: document.querySelectorAll(".media__group--a .media__piece")
        .length,
      groupB: document.querySelectorAll(".media__group--b .media__piece")
        .length,
      images: images.length,
      loaded: images.filter(
        (img) => img.complete && img.naturalWidth > 0,
      ).length,
      pending,
      badAttributes,
      wallWidth: (() => {
        const wall = document.querySelector(".media__wall");
        return wall ? wall.getBoundingClientRect().width : null;
      })(),
      overflow: {
        documentWidth: doc.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        layoutWidth: document.body.getBoundingClientRect().width,
        viewportWidth: window.innerWidth,
      },
      footerAtBottom:
        footerRect !== null &&
        footerRect.width > 0 &&
        footerRect.height > 0 &&
        footerRect.bottom <= window.innerHeight + 1,
      copyrightText: copyright ? copyright.textContent.trim() : null,
      copyrightVisible: inViewport(copyright),
      lookText: (() => {
        const look = document.getElementById("media-look-text");
        return look ? look.textContent : null;
      })(),
      repoText: repo ? repo.textContent.trim() : null,
      repoHref: repo ? repo.getAttribute("href") : null,
      repoVisible: inViewport(repo),
      scrollY: window.scrollY,
    };
  });

  check(
    `${label}: media wall is packed`,
    wallPacked === true && mediaState.wallPacked === true,
    { wallPacked, packed: mediaState.wallPacked },
  );
  check(
    `${label}: media wall has 36 pieces in groups 19 and 17`,
    mediaState.pieces === 36 &&
      mediaState.groupA === 19 &&
      mediaState.groupB === 17 &&
      mediaState.groupA + mediaState.groupB === mediaState.pieces,
    {
      pieces: mediaState.pieces,
      groupA: mediaState.groupA,
      groupB: mediaState.groupB,
    },
  );
  check(
    `${label}: all 36 lazy wall images load with natural size`,
    wallLoaded === true &&
      mediaState.images === 36 &&
      mediaState.loaded === 36 &&
      mediaState.pending.length === 0,
    {
      wallLoaded,
      images: mediaState.images,
      loaded: mediaState.loaded,
      pending: mediaState.pending,
    },
  );
  check(
    `${label}: every wall image keeps lazy loading and async decoding`,
    mediaState.images === 36 && mediaState.badAttributes.length === 0,
    mediaState.badAttributes,
  );
  check(
    `${label}: media Look. heading shows its typed text`,
    lookTyped === true && mediaState.lookText === "Look.",
    { lookTyped, lookText: mediaState.lookText },
  );
  check(
    `${label}: page has no horizontal overflow`,
    mediaState.overflow.documentWidth <= mediaState.overflow.layoutWidth &&
      mediaState.overflow.bodyWidth <= mediaState.overflow.layoutWidth,
    mediaState.overflow,
  );
  check(
    `${label}: media wall width fits the layout viewport gutter`,
    mediaState.wallWidth ===
      Math.min(1020, mediaState.overflow.layoutWidth - 24),
    {
      wallWidth: mediaState.wallWidth,
      layoutWidth: mediaState.overflow.layoutWidth,
    },
  );
  check(
    `${label}: footer copyright is visible at the bottom`,
    mediaState.footerAtBottom === true &&
      mediaState.copyrightVisible === true &&
      mediaState.copyrightText === "© 2026 Yuma Tanemura",
    {
      footerAtBottom: mediaState.footerAtBottom,
      visible: mediaState.copyrightVisible,
      text: mediaState.copyrightText,
      scrollY: mediaState.scrollY,
    },
  );
  check(
    `${label}: footer repo link is visible with the expected href`,
    mediaState.repoVisible === true &&
      mediaState.repoText === "GitHub" &&
      mediaState.repoHref ===
        "https://github.com/uma-moebius/yumatanemura.com",
    {
      visible: mediaState.repoVisible,
      text: mediaState.repoText,
      href: mediaState.repoHref,
    },
  );

  const violations = await readCspViolations(page);
  check(
    `${label}: home page raises no CSP violations`,
    violations.length === 0,
    violations,
  );
  check(
    `${label}: home page has no page errors`,
    diagnostics.pageErrors.length === 0,
    diagnostics.pageErrors,
  );
  check(
    `${label}: home page has no console errors`,
    diagnostics.consoleErrors.length === 0,
    diagnostics.consoleErrors,
  );
  check(
    `${label}: home page has no failed requests`,
    diagnostics.requestFailures.length === 0,
    diagnostics.requestFailures,
  );
  check(
    `${label}: home page has no unexpected HTTP error responses`,
    diagnostics.httpErrors.length === 0,
    diagnostics.httpErrors,
  );
}

async function checkNotFound(context, origin, label) {
  const page = await context.newPage();
  const diagnostics = attachDiagnostics(page);
  try {
    const response = await page.goto(origin + "/does-not-exist", {
      waitUntil: "load",
    });
    check(
      `${label}: missing page responds with 404`,
      response !== null && response.status() === 404,
      response === null ? null : response.status(),
    );
    const notFoundCsp =
      response === null
        ? null
        : response.headers()["content-security-policy"];
    check(
      `${label}: 404 response carries the global CSP header`,
      notFoundCsp === GLOBAL_HEADERS["content-security-policy"],
      notFoundCsp,
    );

    const state = await page.evaluate(() => {
      const visible = (element) => {
        if (!element) return false;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          style.opacity !== "0"
        );
      };
      const message = document.querySelector(".not-found__title");
      const home = document.querySelector(".not-found a");
      const title = document.querySelector(".site-title");
      const main = document.querySelector("main");
      const doc = document.documentElement;
      return {
        messageTag: message ? message.tagName : null,
        messageText: message ? message.textContent.trim() : null,
        messageVisible: visible(message),
        h1Count: document.querySelectorAll("h1").length,
        h1Text: [...document.querySelectorAll("h1")].map((el) =>
          el.textContent.trim(),
        ),
        mainCount: document.querySelectorAll("main").length,
        mainHasMessage: main ? main.contains(message) : false,
        homeText: home ? home.textContent.trim() : null,
        homeHref: home ? home.getAttribute("href") : null,
        homeVisible: visible(home),
        titleTag: title ? title.tagName : null,
        titleText: title ? title.textContent.trim() : null,
        titleVisible: visible(title),
        cornerCount: document.querySelectorAll(".corner").length,
        documentWidth: doc.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        layoutWidth: document.body.getBoundingClientRect().width,
      };
    });
    const metrics = await page.evaluate(collectTextMetrics, notFoundTextSpec);

    await page.keyboard.press("Tab");
    const keyboardFocus = await activeLinkState(page);
    check(
      `${label}: 404 Home link shows a 2px keyboard focus outline`,
      keyboardFocus !== null &&
        keyboardFocus.text === "Home" &&
        keyboardFocus.href === "/" &&
        focusOutlineOk(keyboardFocus) &&
        keyboardFocus.width >= 24 &&
        keyboardFocus.height >= 24,
      keyboardFocus,
    );

    const home = page.locator(".not-found a.link");
    let focused = false;
    try {
      await home.focus();
      focused = await home.evaluate(
        (element) => document.activeElement === element,
      );
    } catch (error) {
      focused = false;
    }

    check(
      `${label}: 404 message is visible`,
      state.messageVisible === true &&
        state.messageText === "404 — このページはありません。",
      { visible: state.messageVisible, text: state.messageText },
    );
    check(
      `${label}: 404 message is the only h1 inside main`,
      state.messageTag === "H1" &&
        state.h1Count === 1 &&
        state.h1Text[0] === "404 — このページはありません。" &&
        state.mainCount === 1 &&
        state.mainHasMessage === true,
      {
        tag: state.messageTag,
        h1Count: state.h1Count,
        h1Text: state.h1Text,
        mainCount: state.mainCount,
        mainHasMessage: state.mainHasMessage,
      },
    );
    check(
      `${label}: 404 Home link is visible and focusable`,
      state.homeVisible === true &&
        state.homeText === "Home" &&
        state.homeHref === "/" &&
        focused === true,
      {
        visible: state.homeVisible,
        text: state.homeText,
        href: state.homeHref,
        focused,
      },
    );
    check(
      `${label}: 404 site title stays a non-heading span`,
      state.titleVisible === true &&
        state.titleText === "Yuma Tanemura" &&
        state.titleTag === "SPAN",
      {
        visible: state.titleVisible,
        text: state.titleText,
        tag: state.titleTag,
      },
    );
    check(
      `${label}: 404 small text is at least 12px`,
      smallTextOk(metrics.fonts),
      metrics.fonts,
    );
    check(
      `${label}: 404 Home tap target is at least 24px square`,
      targetsOk(metrics.targets),
      metrics.targets,
    );
    check(
      `${label}: 404 key text meets 4.5:1 contrast on white`,
      contrastsOk(metrics.contrasts),
      metrics.contrasts,
    );
    check(
      `${label}: 404 page has no horizontal overflow`,
      state.documentWidth <= state.layoutWidth &&
        state.bodyWidth <= state.layoutWidth,
      {
        documentWidth: state.documentWidth,
        bodyWidth: state.bodyWidth,
        layoutWidth: state.layoutWidth,
      },
    );
    check(
      `${label}: 404 page has no corner elements`,
      state.cornerCount === 0,
      state.cornerCount,
    );

    const violations = await readCspViolations(page);
    const expectedHttpError = `404 ${origin}/does-not-exist`;
    const unexpectedHttpErrors = diagnostics.httpErrors.filter(
      (entry) => entry !== expectedHttpError,
    );
    const expectedConsoleErrors = diagnostics.consoleErrors.filter(
      (entry) =>
        entry.url === origin + "/does-not-exist" &&
        entry.text ===
          "Failed to load resource: the server responded with a status of 404 (Not Found)",
    );
    const unexpectedConsoleErrors = diagnostics.consoleErrors.filter(
      (entry) => !expectedConsoleErrors.includes(entry),
    );
    check(
      `${label}: 404 page raises no CSP violations`,
      violations.length === 0,
      violations,
    );
    check(
      `${label}: 404 page has no page errors`,
      diagnostics.pageErrors.length === 0,
      diagnostics.pageErrors,
    );
    check(
      `${label}: 404 page has no console errors`,
      unexpectedConsoleErrors.length === 0,
      {
        unexpected: unexpectedConsoleErrors,
        all: diagnostics.consoleErrors,
      },
    );
    check(
      `${label}: 404 page has no failed requests`,
      diagnostics.requestFailures.length === 0,
      diagnostics.requestFailures,
    );
    check(
      `${label}: 404 page has no unexpected HTTP error responses`,
      unexpectedHttpErrors.length === 0,
      {
        unexpected: unexpectedHttpErrors,
        all: diagnostics.httpErrors,
      },
    );
  } finally {
    await page.close().catch(() => {});
  }
}

async function waitForSceneDrawsSettled(page, quietMs = 500, timeoutMs = 6000) {
  const started = Date.now();
  let previous = await page.evaluate(() => window.__runtimeProbe.draws.scene);
  let unchangedSince = null;
  while (Date.now() - started < timeoutMs) {
    await page.waitForTimeout(100);
    const current = await page.evaluate(
      () => window.__runtimeProbe.draws.scene,
    );
    if (current === previous) {
      if (unchangedSince === null) unchangedSince = Date.now();
      if (Date.now() - unchangedSince >= quietMs) {
        return { stable: true, count: current };
      }
    } else {
      previous = current;
      unchangedSince = null;
    }
  }
  return { stable: false, count: previous };
}

async function checkRuntimePerformance(browser, origin, label, width, height) {
  const runtimeLabel = `${label} runtime`;
  const context = await browser.newContext({ viewport: { width, height } });
  try {
    await context.addInitScript(installCspCollector);
    await context.addInitScript(installRuntimeProbe);
    await installMediaRoute(context);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    const diagnostics = attachDiagnostics(page);
    const response = await page.goto(origin + "/", { waitUntil: "load" });
    check(
      `${runtimeLabel}: home responds with 200`,
      response !== null && response.status() === 200,
      response === null ? null : response.status(),
    );
    const running = await waitFor(
      page,
      () => {
        const probe = window.__runtimeProbe;
        const hint = document.getElementById("drag-hint");
        return (
          probe.draws.scene > 0 && hint !== null && hint.hidden === false
        );
      },
      null,
      10000,
    );
    const startup = await page.evaluate(() => {
      const probe = window.__runtimeProbe;
      const root = document.documentElement;
      return {
        contexts: probe.contexts.slice(),
        sceneDraws: probe.draws.scene,
        coverDraws: probe.draws["about-cover"],
        multisampleAllocations: probe.multisampleAllocations,
        blits: probe.blits,
        aboutReady: root.classList.contains("about-ready"),
        aboutPinned: root.classList.contains("about-pinned"),
      };
    });
    check(
      `${runtimeLabel}: startup creates only the scene WebGL2 context without MSAA`,
      running === true &&
        startup.contexts.length === 1 &&
        startup.contexts[0].id === "scene" &&
        startup.contexts[0].created === true &&
        startup.contexts[0].alpha === false &&
        startup.contexts[0].antialias === false &&
        startup.multisampleAllocations === 0 &&
        startup.blits === 0 &&
        startup.coverDraws === 0 &&
        startup.sceneDraws > 0 &&
        startup.aboutReady === false &&
        startup.aboutPinned === false,
      startup,
    );

    const drawing = await waitFor(
      page,
      (base) => window.__runtimeProbe.draws.scene >= base + 20,
      startup.sceneDraws,
      5000,
    );
    check(
      `${runtimeLabel}: scene draw calls keep advancing while onscreen`,
      drawing === true,
      { drawing, startupDraws: startup.sceneDraws },
    );

    await page.evaluate(() => {
      const stage = document.getElementById("about-stage");
      const top =
        window.scrollY +
        stage.getBoundingClientRect().top -
        window.innerHeight * 0.1;
      window.scrollTo({
        top: Math.max(0, top),
        left: 0,
        behavior: "instant",
      });
    });
    const aboutActive = await waitFor(
      page,
      () => {
        const probe = window.__runtimeProbe;
        const root = document.documentElement;
        const cover = document.getElementById("about-cover");
        return (
          root.classList.contains("about-ready") &&
          root.classList.contains("about-pinned") &&
          probe.contexts.filter((entry) => entry.id === "about-cover")
            .length === 1 &&
          probe.draws["about-cover"] > 0 &&
          cover !== null &&
          cover.hidden === false &&
          getComputedStyle(document.getElementById("about")).visibility ===
            "visible"
        );
      },
      null,
      6000,
    );
    const aboutState = await page.evaluate(() => {
      const probe = window.__runtimeProbe;
      const cover = document.getElementById("about-cover");
      return {
        contexts: probe.contexts.slice(),
        coverDraws: probe.draws["about-cover"],
        coverHidden: cover ? cover.hidden : null,
        rootClass: document.documentElement.className,
        aboutVisible:
          getComputedStyle(document.getElementById("about")).visibility ===
          "visible",
      };
    });
    check(
      `${runtimeLabel}: approaching About creates one cover WebGL2 context and draws it`,
      aboutActive === true &&
        aboutState.contexts.length === 2 &&
        aboutState.contexts[1].id === "about-cover" &&
        aboutState.contexts[1].created === true &&
        aboutState.coverDraws > 0 &&
        aboutState.coverHidden === false &&
        aboutState.aboutVisible === true,
      aboutState,
    );

    await page.evaluate(() => {
      window.dispatchEvent(new Event("resize"));
      window.dispatchEvent(new Event("scroll"));
      window.dispatchEvent(new Event("resize"));
    });
    await page.waitForTimeout(200);
    const afterSync = await page.evaluate(() => {
      const probe = window.__runtimeProbe;
      return {
        contexts: probe.contexts.slice(),
        coverDraws: probe.draws["about-cover"],
        coverContextCount: probe.contexts.filter(
          (entry) => entry.id === "about-cover",
        ).length,
        coverCanvasCount: document.querySelectorAll("#about-cover").length,
        aboutReady: document.documentElement.classList.contains("about-ready"),
      };
    });
    check(
      `${runtimeLabel}: repeated scroll and resize sync reuses the cover context`,
      afterSync.contexts.length === 2 &&
        afterSync.coverContextCount === 1 &&
        afterSync.coverCanvasCount === 1 &&
        afterSync.aboutReady === true &&
        afterSync.coverDraws >= aboutState.coverDraws,
      afterSync,
    );

    await page.evaluate(() => {
      const media = document.getElementById("media");
      window.scrollTo({
        top: window.scrollY + media.getBoundingClientRect().top,
        left: 0,
        behavior: "instant",
      });
    });
    const pausedAtMedia = await waitForSceneDrawsSettled(page);
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        left: 0,
        behavior: "instant",
      }),
    );
    const pausedAtFooter = await waitForSceneDrawsSettled(page);
    check(
      `${runtimeLabel}: scene draw calls stop while scrolled to Media and footer`,
      pausedAtMedia.stable === true &&
        pausedAtMedia.count > startup.sceneDraws &&
        pausedAtFooter.stable === true &&
        pausedAtFooter.count === pausedAtMedia.count,
      { pausedAtMedia, pausedAtFooter, startupDraws: startup.sceneDraws },
    );

    await page.evaluate(() =>
      window.scrollTo({ top: 0, left: 0, behavior: "instant" }),
    );
    const resumed = await waitFor(
      page,
      (base) => window.__runtimeProbe.draws.scene > base + 10,
      pausedAtFooter.count,
      6000,
    );
    const resumedState = await page.evaluate(() => {
      const probe = window.__runtimeProbe;
      const root = document.documentElement;
      return {
        contexts: probe.contexts.slice(),
        sceneDraws: probe.draws.scene,
        aboutReady: root.classList.contains("about-ready"),
        aboutPinned: root.classList.contains("about-pinned"),
      };
    });
    check(
      `${runtimeLabel}: returning to the top resumes draws without recreating resources`,
      resumed === true &&
        resumedState.sceneDraws > pausedAtFooter.count &&
        resumedState.contexts.length === 2 &&
        resumedState.contexts[0].id === "scene" &&
        resumedState.aboutReady === false &&
        resumedState.aboutPinned === false,
      { resumed, ...resumedState },
    );

    await page.goto(origin + "/#about", { waitUntil: "load" });
    const deepLinked = await waitFor(
      page,
      () => {
        const probe = window.__runtimeProbe;
        const root = document.documentElement;
        return (
          window.scrollY > 0 &&
          root.classList.contains("about-ready") &&
          root.classList.contains("about-pinned") &&
          probe.contexts.filter((entry) => entry.id === "about-cover")
            .length === 1 &&
          probe.draws["about-cover"] > 0 &&
          getComputedStyle(document.getElementById("about")).visibility ===
            "visible"
        );
      },
      null,
      10000,
    );
    const deepLinkState = await page.evaluate(() => {
      const probe = window.__runtimeProbe;
      return {
        scrollY: window.scrollY,
        contexts: probe.contexts.slice(),
        coverDraws: probe.draws["about-cover"],
        rootClass: document.documentElement.className,
        aboutVisible:
          getComputedStyle(document.getElementById("about")).visibility ===
          "visible",
      };
    });
    check(
      `${runtimeLabel}: #about deep link initializes one cover context and draws it`,
      deepLinked === true &&
        deepLinkState.scrollY > 0 &&
        deepLinkState.contexts.length === 2 &&
        deepLinkState.contexts.filter(
          (entry) => entry.id === "about-cover",
        ).length === 1 &&
        deepLinkState.coverDraws > 0 &&
        deepLinkState.aboutVisible === true,
      deepLinkState,
    );

    await page.goto(origin + "/", { waitUntil: "load" });
    const freshStart = await waitFor(
      page,
      () => {
        const probe = window.__runtimeProbe;
        const hint = document.getElementById("drag-hint");
        return (
          probe.draws.scene > 0 &&
          probe.contexts.length === 1 &&
          hint !== null &&
          hint.hidden === false
        );
      },
      null,
      10000,
    );
    await page.evaluate(() => {
      const stage = document.getElementById("about-stage");
      const top =
        window.scrollY +
        stage.getBoundingClientRect().top -
        window.innerHeight * 0.1;
      window.scrollTo({
        top: Math.max(0, top),
        left: 0,
        behavior: "instant",
      });
    });
    const nearAbout = await waitFor(
      page,
      () => {
        const probe = window.__runtimeProbe;
        return (
          document.documentElement.classList.contains("about-ready") &&
          probe.draws["about-cover"] > 0
        );
      },
      null,
      6000,
    );
    const savedY = await page.evaluate(() => window.scrollY);
    await page.reload({ waitUntil: "load" });
    const restored = await waitFor(
      page,
      (saved) => {
        const probe = window.__runtimeProbe;
        const root = document.documentElement;
        return (
          window.scrollY > 0 &&
          Math.abs(window.scrollY - saved) < window.innerHeight &&
          root.classList.contains("about-ready") &&
          probe.contexts.filter((entry) => entry.id === "about-cover")
            .length === 1 &&
          probe.draws["about-cover"] > 0 &&
          getComputedStyle(document.getElementById("about")).visibility ===
            "visible"
        );
      },
      savedY,
      10000,
    );
    const restoredState = await page.evaluate(() => {
      const probe = window.__runtimeProbe;
      return {
        scrollY: window.scrollY,
        contexts: probe.contexts.slice(),
        coverDraws: probe.draws["about-cover"],
        rootClass: document.documentElement.className,
        aboutVisible:
          getComputedStyle(document.getElementById("about")).visibility ===
          "visible",
      };
    });
    check(
      `${runtimeLabel}: reload scroll restoration initializes one cover context and draws it`,
      freshStart === true &&
        nearAbout === true &&
        restored === true &&
        restoredState.contexts.length === 2 &&
        restoredState.contexts.filter(
          (entry) => entry.id === "about-cover",
        ).length === 1 &&
        restoredState.coverDraws > 0 &&
        restoredState.aboutVisible === true,
      { freshStart, nearAbout, restored, savedY, ...restoredState },
    );

    const violations = await readCspViolations(page);
    check(
      `${runtimeLabel}: page raises no CSP violations`,
      violations.length === 0,
      violations,
    );
    check(
      `${runtimeLabel}: page has no page errors`,
      diagnostics.pageErrors.length === 0,
      diagnostics.pageErrors,
    );
    check(
      `${runtimeLabel}: page has no console errors`,
      diagnostics.consoleErrors.length === 0,
      diagnostics.consoleErrors,
    );
    check(
      `${runtimeLabel}: page has no failed requests`,
      diagnostics.requestFailures.length === 0,
      diagnostics.requestFailures,
    );
    check(
      `${runtimeLabel}: page has no unexpected HTTP error responses`,
      diagnostics.httpErrors.length === 0,
      diagnostics.httpErrors,
    );
  } finally {
    await context.close().catch(() => {});
  }
}

async function runViewport(browser, origin, label, width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  try {
    await context.addInitScript(installCspCollector);
    await installMediaRoute(context);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    await checkHome(page, origin, label, width, height);
    await page.close().catch(() => {});
    await checkNotFound(context, origin, label);
    await checkHomeAccessibility(context, origin, label, width, height);
  } finally {
    await context.close().catch(() => {});
  }
  await checkRuntimePerformance(browser, origin, label, width, height);
}

async function readWallLayout(page) {
  return page.evaluate(() => {
    const wall = document.querySelector(".media__wall");
    const wallRect = wall.getBoundingClientRect();
    const pieces = [...document.querySelectorAll(".media__piece")];
    const rects = pieces.map((piece) => {
      const rect = piece.getBoundingClientRect();
      return {
        left: rect.left - wallRect.left,
        right: rect.right - wallRect.left,
        top: rect.top - wallRect.top,
        bottom: rect.bottom - wallRect.top,
      };
    });
    let overlap = null;
    for (let i = 0; i < rects.length && overlap === null; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        const dx =
          Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const dy =
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (dx > 0.5 && dy > 0.5) {
          overlap = { a: i, b: j, dx, dy };
          break;
        }
      }
    }
    const doc = document.documentElement;
    return {
      packed: wall.classList.contains("media__wall--packed"),
      wallWidth: wallRect.width,
      wallHeight: wallRect.height,
      layoutWidth: document.body.getBoundingClientRect().width,
      scrollWidth: doc.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      groupHeights: [...document.querySelectorAll(".media__group")].map(
        (group) => group.getBoundingClientRect().height,
      ),
      pieces: pieces.length,
      outOfBounds: rects.filter(
        (rect) =>
          rect.left < -0.5 ||
          rect.right > wallRect.width + 0.5 ||
          rect.top < -0.5 ||
          rect.bottom > wallRect.height + 0.5,
      ).length,
      overlap,
      styles: pieces.map(
        (piece) => `${piece.style.left}|${piece.style.top}|${piece.style.width}`,
      ),
    };
  });
}

async function checkWallResponsive(browser, origin) {
  const label = "wall responsive";
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  try {
    await context.addInitScript(installCspCollector);
    await installMediaRoute(context);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    const diagnostics = attachDiagnostics(page);
    const response = await page.goto(origin + "/", { waitUntil: "load" });
    check(
      `${label}: home responds with 200`,
      response !== null && response.status() === 200,
      response === null ? null : response.status(),
    );
    const initialPacked = await waitFor(
      page,
      () => document.querySelector(".media__wall--packed") !== null,
      null,
      10000,
    );
    const settle = () =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            requestAnimationFrame(() =>
              requestAnimationFrame(() => setTimeout(resolve, 0)),
            );
          }),
      );
    await page.evaluate(() =>
      document
        .getElementById("media")
        .scrollIntoView({ behavior: "instant", block: "start" }),
    );
    const targetY = await page.evaluate(() =>
      Math.max(
        0,
        Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
        ) - window.innerHeight,
      ),
    );
    const startY = await page.evaluate(() => window.scrollY);
    for (let top = startY + 500; top < targetY; top += 500) {
      await page.evaluate(
        (value) =>
          window.scrollTo({ top: value, left: 0, behavior: "instant" }),
        top,
      );
      await page.waitForTimeout(120);
    }
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        left: 0,
        behavior: "instant",
      }),
    );
    const loaded = await waitFor(
      page,
      () => {
        const images = [...document.querySelectorAll(".media__piece img")];
        return (
          images.length === 36 &&
          images.every((img) => img.complete && img.naturalWidth > 0)
        );
      },
      null,
      30000,
    );
    await page.evaluate(() =>
      document
        .getElementById("media")
        .scrollIntoView({ behavior: "instant", block: "start" }),
    );
    await settle();
    const resize = async (width) => {
      await page.setViewportSize({ width, height: 844 });
      await settle();
      return readWallLayout(page);
    };
    const initial390 = await readWallLayout(page);
    await page.evaluate(() => {
      window.__wallLayoutCalls = 0;
      const original = window.wallLayoutMode;
      window.wallLayoutMode = function (...args) {
        window.__wallLayoutCalls += 1;
        return original.apply(this, args);
      };
    });
    const layoutCalls = () => page.evaluate(() => window.__wallLayoutCalls);

    const state600 = await resize(600);
    const calls600 = await layoutCalls();
    check(
      `${label}: resizing to an uncached width computes each group once`,
      initialPacked === true &&
        loaded === true &&
        calls600 === state600.groupHeights.length &&
        calls600 > 0,
      { initialPacked, loaded, calls600 },
    );
    const state760 = await resize(760);
    const calls760 = await layoutCalls();
    const state600Cached = await resize(600);
    const calls600Cached = await layoutCalls();
    const state390Cached = await resize(390);
    const calls390Cached = await layoutCalls();
    check(
      `${label}: resizing back reuses cached layouts without recomputing`,
      calls760 === calls600 * 2 &&
        calls600Cached === calls760 &&
        calls390Cached === calls760,
      { calls600, calls760, calls600Cached, calls390Cached },
    );
    check(
      `${label}: cached layouts restore identical geometry and styles`,
      JSON.stringify(state390Cached.styles) ===
        JSON.stringify(initial390.styles) &&
        Math.abs(state390Cached.wallHeight - initial390.wallHeight) < 0.01 &&
        JSON.stringify(state600Cached.styles) ===
          JSON.stringify(state600.styles) &&
        Math.abs(state600Cached.wallHeight - state600.wallHeight) < 0.01,
      {
        initialHeight: initial390.wallHeight,
        restoredHeight: state390Cached.wallHeight,
        height600: state600.wallHeight,
        restored600: state600Cached.wallHeight,
      },
    );

    const states = {
      360: await resize(360),
      390: state390Cached,
      430: await resize(430),
      600: state600Cached,
      700: await resize(700),
      760: state760,
      761: await resize(761),
      1024: await resize(1024),
      1440: await resize(1440),
    };
    for (const [width, state] of Object.entries(states)) {
      check(
        `${label} ${width}px: packed layout fits wall width without overflow, overlap, or clipping`,
        state.packed === true &&
          state.pieces === 36 &&
          state.scrollWidth <= state.layoutWidth &&
          state.bodyWidth <= state.layoutWidth &&
          Math.abs(
            state.wallWidth - Math.min(1020, state.layoutWidth - 24),
          ) < 1 &&
          state.outOfBounds === 0 &&
          state.overlap === null,
        {
          packed: state.packed,
          pieces: state.pieces,
          overflow: [state.scrollWidth, state.bodyWidth, state.layoutWidth],
          wallWidth: state.wallWidth,
          layoutWidth: state.layoutWidth,
          outOfBounds: state.outOfBounds,
          overlap: state.overlap,
        },
      );
    }
    const near = (a, b, tolerance = 1.5) => Math.abs(a - b) <= tolerance;
    check(
      `${label}: 760px and 761px wall heights stay continuous across the breakpoint`,
      states[760].wallHeight < 2200 &&
        states[761].wallHeight < 2200 &&
        Math.abs(states[760].wallHeight - states[761].wallHeight) <= 120,
      {
        760: states[760].wallHeight,
        761: states[761].wallHeight,
        difference: Math.abs(states[760].wallHeight - states[761].wallHeight),
      },
    );
    const callsSweep = await layoutCalls();
    const final390 = await resize(390);
    const callsFinal = await layoutCalls();
    check(
      `${label}: returning to a prior width after a sweep still uses the cache`,
      callsFinal === callsSweep &&
        JSON.stringify(final390.styles) === JSON.stringify(initial390.styles),
      {
        callsSweep,
        callsFinal,
        height: final390.wallHeight,
      },
    );

    const gutter = await page.evaluate(
      () =>
        window.innerWidth - document.body.getBoundingClientRect().width,
    );
    const resizeToLayoutWidth = async (targetWidth) => {
      let viewportWidth = Math.round(targetWidth + gutter);
      await page.setViewportSize({ width: viewportWidth, height: 844 });
      await settle();
      const measured = await page.evaluate(
        () => document.body.getBoundingClientRect().width,
      );
      if (Math.abs(measured - targetWidth) > 0.5) {
        viewportWidth = Math.round(viewportWidth + targetWidth - measured);
        await page.setViewportSize({ width: viewportWidth, height: 844 });
        await settle();
      }
      return readWallLayout(page);
    };
    const referenceHeights = {};
    const referenceLayoutWidths = {};
    for (const width of [360, 390, 430, 1024, 1440]) {
      const reference = await resizeToLayoutWidth(width);
      referenceHeights[width] = reference.wallHeight;
      referenceLayoutWidths[width] = reference.layoutWidth;
    }
    check(
      `${label}: phone widths keep their reference wall heights`,
      near(referenceHeights[360], 2049.8) &&
        near(referenceHeights[390], 2224.4) &&
        near(referenceHeights[430], 2452.6),
      {
        360: referenceHeights[360],
        390: referenceHeights[390],
        430: referenceHeights[430],
        layoutWidths: referenceLayoutWidths,
      },
    );
    check(
      `${label}: desktop widths keep their reference wall heights`,
      near(referenceHeights[1024], 2119.3) &&
        near(referenceHeights[1440], 2166.4),
      {
        1024: referenceHeights[1024],
        1440: referenceHeights[1440],
        layoutWidths: referenceLayoutWidths,
      },
    );

    const violations = await readCspViolations(page);
    check(
      `${label}: page raises no CSP violations`,
      violations.length === 0,
      violations,
    );
    check(
      `${label}: page has no page or console errors`,
      diagnostics.pageErrors.length === 0 &&
        diagnostics.consoleErrors.length === 0,
      {
        pageErrors: diagnostics.pageErrors,
        consoleErrors: diagnostics.consoleErrors,
      },
    );
    check(
      `${label}: page has no failed requests or HTTP errors`,
      diagnostics.requestFailures.length === 0 &&
        diagnostics.httpErrors.length === 0,
      {
        requestFailures: diagnostics.requestFailures,
        httpErrors: diagnostics.httpErrors,
      },
    );
  } finally {
    await context.close().catch(() => {});
  }
}

async function main() {
  const expected = wallExpectedCounts();
  if (expected.total !== 36) {
    console.error(
      `FAIL public/index.html has ${expected.total} media__piece figures, expected 36`,
    );
    failures += 1;
  }
  if (LIVE_MEDIA) {
    console.log("# media: live https://media.yumatanemura.com");
  } else if (LOCAL_MEDIA_FILES.size > 0) {
    console.log(
      `# local media interception: ${LOCAL_MEDIA_FILES.size} file(s) under public/media, placeholders for the rest`,
    );
  } else {
    console.log(
      `# media: ${MEDIA_DIMENSIONS.size} deterministic SVG placeholder(s)`,
    );
  }

  let server = null;
  let browser = null;
  try {
    const started = await startServer();
    server = started.server;
    browser = await chromium.launch({
      headless: true,
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
        "--disable-dev-shm-usage",
      ],
    });
    for (const [label, width, height] of [
      ["desktop 1440x900", 1440, 900],
      ["mobile 390x844", 390, 844],
    ]) {
      await runViewport(browser, started.origin, label, width, height);
      await checkNoJavaScript(browser, started.origin, label, width, height);
      await checkWebGLFailure(browser, started.origin, label, width, height);
    }
    await checkWallResponsive(browser, started.origin);
  } catch (error) {
    check(
      "browser smoke runs to completion",
      false,
      String(error && error.stack ? error.stack : error),
    );
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await closeServer(server);
  }

  if (failures > 0) {
    console.error(`\n${failures} check(s) failed`);
    process.exitCode = 1;
  } else {
    console.log("\nall checks passed");
  }
}

main();
