const fs = require("fs");
const http = require("http");
const path = require("path");
const { firefox } = require("playwright");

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
        // Fall through to the live URL if the local file cannot be served.
      }
    }
    try {
      await route.continue();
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
      state.consoleErrors.push(message.text());
    }
  });
  page.on("requestfailed", (request) => {
    const failure = request.failure();
    state.requestFailures.push(
      `${request.method()} ${request.url()} :: ${
        failure && failure.errorText ? failure.errorText : "failed"
      }`,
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
    `${label}: drag hint is visible before scrolling`,
    scene.hintHidden === false && scene.hintVisible === true,
    {
      hidden: scene.hintHidden,
      visible: scene.hintVisible,
      canvasSize: scene.canvasSize,
    },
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
      overflow: {
        documentWidth: doc.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        viewportWidth: window.innerWidth,
      },
      footerAtBottom:
        footerRect !== null &&
        footerRect.width > 0 &&
        footerRect.height > 0 &&
        footerRect.bottom <= window.innerHeight + 1,
      copyrightText: copyright ? copyright.textContent.trim() : null,
      copyrightVisible: inViewport(copyright),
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
    `${label}: page has no horizontal overflow`,
    mediaState.overflow.documentWidth <=
      mediaState.overflow.viewportWidth &&
      mediaState.overflow.bodyWidth <= mediaState.overflow.viewportWidth,
    mediaState.overflow,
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
      const message = document.querySelector(".not-found p");
      const home = document.querySelector(".not-found a");
      const title = document.querySelector(".site-title");
      return {
        messageText: message ? message.textContent.trim() : null,
        messageVisible: visible(message),
        homeText: home ? home.textContent.trim() : null,
        homeHref: home ? home.getAttribute("href") : null,
        homeVisible: visible(home),
        titleText: title ? title.textContent.trim() : null,
        titleVisible: visible(title),
        cornerCount: document.querySelectorAll(".corner").length,
      };
    });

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
      `${label}: 404 site title is visible`,
      state.titleVisible === true && state.titleText === "Yuma Tanemura",
      { visible: state.titleVisible, text: state.titleText },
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
      diagnostics.consoleErrors.length === 0,
      diagnostics.consoleErrors,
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
  if (LOCAL_MEDIA_FILES.size > 0) {
    console.log(
      `# local media interception: ${LOCAL_MEDIA_FILES.size} file(s) under public/media`,
    );
  } else {
    console.log("# media: live https://media.yumatanemura.com");
  }

  let server = null;
  let browser = null;
  try {
    const started = await startServer();
    server = started.server;
    browser = await firefox.launch({ headless: true });
    for (const [label, width, height] of [
      ["desktop 1440x900", 1440, 900],
      ["mobile 390x844", 390, 844],
    ]) {
      await runViewport(browser, started.origin, label, width, height);
    }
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
