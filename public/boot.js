if (typeof start === 'function') {
    start();
};

var NAVITEMS = document.querySelectorAll('[data-page]');
var ABOUT = document.getElementById('about');
var ABOUTSTAGE = document.getElementById('about-stage');
var ABOUTTARGET = ABOUTSTAGE || ABOUT;
function markPage(page) {
    for (var item = null, _js_idx1 = 0; _js_idx1 < NAVITEMS.length; _js_idx1 += 1) {
        item = NAVITEMS[_js_idx1];
        var current = item.dataset.page === page;
        item.classList.toggle('index__item--current', current);
        item.classList.toggle('index__item--next', !current);
    };
};
if (ABOUTTARGET && typeof IntersectionObserver === 'function') {
    (function () {
        var observer = new IntersectionObserver(function (entries) {
            __PS_MV_REG = [];
            return markPage(entries[0].isIntersecting ? 'about' : 'home');
        }, { rootMargin : '-50% 0px -50% 0px' });
        __PS_MV_REG = [];
        return observer.observe(ABOUTTARGET);
    })();
};

function makeCoverSettings() {
    return { pin : 0.6,
             exit : 0.45,
             helloStart : 0.74,
             wipe : 0.6,
             band : 0.26,
             shrinkSteps : 5,
             jitter : 0.07,
             blob : 0.12,
             maxDpr : 2,
             cellCount : 128,
             gridAngle : 45,
             popSteps : 20,
             popGroup : 2,
             popNoiseScale : 0.06
           };
};
var COVERVERTEXSOURCE = 'attribute vec2 aPosition; void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }';
var COVERFRAGMENTSOURCE = 'precision highp float;\nuniform vec2 uResolution;\nuniform float uPitch;\nuniform float uProgress;\nuniform float uPopSteps;\nuniform float uPopGroup;\nuniform float uPopJitter;\nuniform float uPopBlob;\nuniform float uPopNoiseScale;\nuniform float uBand;\nuniform float uShrinkSteps;\nuniform float uExit;\n\nfloat popHash(vec2 p) {\n  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);\n}\n\nfloat popNoise(vec2 p) {\n  vec2 i = floor(p);\n  vec2 f = fract(p);\n  vec2 u = f * f * (3.0 - 2.0 * f);\n  float n00 = popHash(i);\n  float n10 = popHash(i + vec2(1.0, 0.0));\n  float n01 = popHash(i + vec2(0.0, 1.0));\n  float n11 = popHash(i + vec2(1.0, 1.0));\n  return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y);\n}\n\nfloat radiusCurve(float darkness) {\n  float d = clamp(darkness, 0.0, 1.0);\n  float coefficient = d < 0.70\n    ? 0.5\n    : mix(0.5, 0.71, smoothstep(0.70, 1.0, d));\n  return coefficient * sqrt(d);\n}\n\nvoid main() {\n  float angle = radians(45.0);\n  float c = cos(angle); float s = sin(angle);\n  vec2 pixel = floor(gl_FragCoord.xy) + 0.5;\n  vec2 offset = pixel - uResolution * 0.5;\n  vec2 q = vec2(c * offset.x + s * offset.y, -s * offset.x + c * offset.y) / uPitch;\n  vec2 cell = floor(q);\n  float group = max(uPopGroup, 1.0);\n  vec2 groupId = floor(cell / group);\n  vec2 groupCenterQ = (groupId + 0.5) * group;\n  vec2 groupCenter = uResolution * 0.5 + uPitch * vec2(c * groupCenterQ.x - s * groupCenterQ.y, s * groupCenterQ.x + c * groupCenterQ.y);\n  float vertical = clamp(groupCenter.y / uResolution.y, 0.0, 1.0);\n  float order = mix(vertical, 1.0 - vertical, uExit);\n  float blob = popNoise(groupCenterQ * uPopNoiseScale + vec2(7.3, 4.1));\n  float h = popHash(groupId + vec2(17.0, 31.0));\n  float envelope = 4.0 * order * (1.0 - order);\n  float rank = clamp(order + envelope * ((blob * 2.0 - 1.0) * uPopBlob + (h * 2.0 - 1.0) * uPopJitter), 0.0, 1.0);\n  float stepped = (floor(rank * uPopSteps) + 1.0) / uPopSteps;\n  float cutoff = (stepped + uBand) / (1.0 + uBand);\n  float progress = mix(uProgress, 1.0 - uProgress, uExit);\n  float alive = 1.0 - step(cutoff, progress);\n  float edge = clamp((cutoff - progress) * (1.0 + uBand) / uBand, 0.0, 1.0);\n  float edgeStep = floor(edge * uShrinkSteps) / uShrinkSteps;\n  vec2 centerQ = cell + 0.5;\n  vec2 center = uResolution * 0.5 + uPitch * vec2(c * centerQ.x - s * centerQ.y, s * centerQ.x + c * centerQ.y);\n  float radius = radiusCurve(edgeStep) * uPitch;\n  float dotMask = step(length(pixel - center), radius);\n  float alpha = dotMask * alive;\n  gl_FragColor = vec4(vec3(1.0) * alpha, alpha);\n}';
function fract(x) {
    __PS_MV_REG = [];
    return x - Math.floor(x);
};
function popHash(x, y) {
    __PS_MV_REG = [];
    return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
};
function popNoise(x, y) {
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var fx = x - ix;
    var fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx);
    var uy = fy * fy * (3 - 2 * fy);
    var a = popHash(ix, iy);
    var b = popHash(ix + 1, iy);
    var c = popHash(ix, iy + 1);
    var d = popHash(ix + 1, iy + 1);
    __PS_MV_REG = [];
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
};
function radiusCurve(d) {
    var dd = Math.min(Math.max(d, 0), 1);
    var u = Math.min(Math.max((dd - 0.7) / 0.3, 0), 1);
    var edge = u * u * (3 - 2 * u);
    var coefficient = dd < 0.7 ? 0.5 : 0.5 + (0.71 - 0.5) * edge;
    __PS_MV_REG = [];
    return coefficient * Math.sqrt(dd);
};
function coverPitch(width, cellCount) {
    __PS_MV_REG = [];
    return Math.max(1, Math.floor(width / Math.max(cellCount, 1) + 0.5));
};
function coverCanvasSize(rectWidth, rectHeight, ratio, maxRatio) {
    var dpr = Math.min(ratio || 1, maxRatio);
    var width = Math.max(1, Math.round(rectWidth * dpr));
    var height = Math.max(1, Math.round(rectHeight * dpr));
    __PS_MV_REG = [];
    return { width : width,
             height : height,
             dpr : dpr
           };
};
function coverEnterProgress(pin, top) {
    __PS_MV_REG = [];
    return Math.max(0, Math.min(1, (pin - top) / pin));
};
function coverExitProgress(exitDist, nextTop) {
    __PS_MV_REG = [];
    return Math.max(0, Math.min(1, 1 - nextTop / exitDist));
};
function coverDrawKey(width, height, progress, exitMode) {
    return width + 'x' + height + ':' + progress.toFixed(5) + ':' + (exitMode ? 1 : 0);
};
function coverUniformValues(settings, progress, exitMode, pitch) {
    return { pitch : pitch,
             progress : progress,
             exit : exitMode ? 1 : 0,
             steps : settings.popSteps,
             group : settings.popGroup,
             jitter : settings.jitter,
             blob : settings.blob,
             noiseScale : settings.popNoiseScale,
             band : settings.band,
             shrinkSteps : settings.shrinkSteps
           };
};
function coverOrder(vertical, exit) {
    return vertical + (1 - 2 * vertical) * exit;
};
function coverRank(order, blob, hash, blobWeight, jitterWeight) {
    var envelope = 4 * order * (1 - order);
    var rank = order + envelope * ((blob * 2 - 1) * blobWeight + (hash * 2 - 1) * jitterWeight);
    __PS_MV_REG = [];
    return Math.min(Math.max(rank, 0), 1);
};
function coverStepped(rank, steps) {
    __PS_MV_REG = [];
    return (Math.floor(rank * steps) + 1) / steps;
};
function coverCutoff(stepped, band) {
    return (stepped + band) / (1 + band);
};
function coverProgress(progress, exit) {
    return progress + (1 - 2 * progress) * exit;
};
function coverAlive(cutoff, progress) {
    return progress >= cutoff ? 0 : 1;
};
function coverEdge(cutoff, progress, band) {
    __PS_MV_REG = [];
    return Math.min(Math.max(((cutoff - progress) * (1 + band)) / band, 0), 1);
};
function coverEdgeStep(edge, shrinkSteps) {
    __PS_MV_REG = [];
    return Math.floor(edge * shrinkSteps) / shrinkSteps;
};
function coverRadius(edgeStep, pitch) {
    __PS_MV_REG = [];
    return radiusCurve(edgeStep) * pitch;
};
function helloWipeProgress(raw, settings) {
    __PS_MV_REG = [];
    return Math.max(0, Math.min(1, (raw - 1) / settings.wipe));
};
function helloExitProgress(exitDist, mediaTop) {
    __PS_MV_REG = [];
    return 1 - coverExitProgress(exitDist, mediaTop);
};
function helloMaskUrl(encoded) {
    return 'url(\"data:image/svg+xml;base64,' + encoded + '\")';
};
function helloMask(settings, progress, reverse, rect, viewportWidth, viewportHeight, ratio) {
    var rectWidth = rect.width;
    var rectHeight = rect.height;
    if (rectWidth <= 0 || rectHeight <= 0) {
        return { count : 0, svg : '' };
    } else {
        var size = coverCanvasSize(viewportWidth, viewportHeight, ratio, settings.maxDpr);
        var dpr2 = size.dpr;
        var wd = size.width;
        var hd = size.height;
        var pitch = coverPitch(wd, settings.cellCount);
        var lx0 = rect.left * dpr2;
        var lx1 = rect.right * dpr2;
        var ly0 = (viewportHeight - rect.bottom) * dpr2;
        var ly1 = (viewportHeight - rect.top) * dpr2;
        var cx0 = wd * 0.5;
        var cy0 = hd * 0.5;
        var c = Math['SQRT1_2'];
        var s = Math['SQRT1_2'];
        var mx = (lx0 + lx1) / 2 - cx0;
        var my = (ly0 + ly1) / 2 - cy0;
        var qx = (c * mx + s * my) / pitch;
        var qy = (-s * mx + c * my) / pitch;
        var pad = Math.hypot((lx1 - lx0) / 2, (ly1 - ly0) / 2) + pitch;
        var range = Math.ceil(pad / pitch) + 1;
        var iStart = Math.floor(qx - range);
        var iEnd = Math.ceil(qx + range);
        var jStart = Math.floor(qy - range);
        var jEnd = Math.ceil(qy + range);
        var group = settings.popGroup;
        var noiseScale = settings.popNoiseScale;
        var band3 = settings.band;
        var shrinkSteps4 = settings.shrinkSteps;
        var popSteps5 = settings.popSteps;
        var circles = [];
        for (var jj = 0; jj < (jEnd - jStart) + 1; jj += 1) {
            var j = jStart + jj;
            for (var ii = 0; ii < (iEnd - iStart) + 1; ii += 1) {
                var i = iStart + ii;
                var centerQx = i + 0.5;
                var centerQy = j + 0.5;
                var x = cx0 + pitch * (c * centerQx - s * centerQy);
                var y = cy0 + pitch * (s * centerQx + c * centerQy);
                if (!(x < lx0 - pitch || x > lx1 + pitch || y < ly0 - pitch || y > ly1 + pitch)) {
                    var gx = Math.floor(i / group);
                    var gy = Math.floor(j / group);
                    var gcx = (gx + 0.5) * group;
                    var gcy = (gy + 0.5) * group;
                    var gyDot = cy0 + pitch * (s * gcx + c * gcy);
                    var vertical = Math.max(0, Math.min(1, gyDot / hd));
                    var order = reverse ? 1 - vertical : vertical;
                    var blob = popNoise(gcx * noiseScale + 7.3, gcy * noiseScale + 4.1);
                    var hash = popHash(gx + 17, gy + 31);
                    var rank = coverRank(order, blob, hash, settings.blob, settings.jitter);
                    var stepped = coverStepped(rank, popSteps5);
                    var cutoff = coverCutoff(stepped, band3);
                    if (progress < cutoff) {
                        var edge = coverEdge(cutoff, progress, band3);
                        var edgeStep = coverEdgeStep(edge, shrinkSteps4);
                        var radius = coverRadius(edgeStep, pitch);
                        if (radius > 0.2 && !(x + radius < lx0 || x - radius > lx1 || y + radius < ly0 || y - radius > ly1)) {
                            var circleX = x / dpr2 - rect.left;
                            var circleY = (viewportHeight - y / dpr2) - rect.top;
                            circles.push('<circle cx=\"' + circleX.toFixed(2) + '\" cy=\"' + circleY.toFixed(2) + '\" r=\"' + (radius / dpr2).toFixed(2) + '\"/>');
                        };
                    };
                };
            };
        };
        if (circles.length === 0) {
            __PS_MV_REG = [];
            return { count : 0, svg : '' };
        } else {
            var svg = '<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"' + rectWidth.toFixed(2) + '\" height=\"' + rectHeight.toFixed(2) + '\" viewBox=\"0 0 ' + rectWidth.toFixed(2) + ' ' + rectHeight.toFixed(2) + '\"><g fill=\"#000\">' + circles.join('') + '</g></svg>';
            __PS_MV_REG = [];
            return { count : circles.length, svg : svg };
        };
    };
};

function setupAboutCover() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.matchMedia === 'function' && typeof window.addEventListener === 'function') {
        var root = document.documentElement;
        var stage = document.getElementById('about-stage');
        var cover = document.getElementById('about-cover');
        if (root && root.classList && stage && typeof stage.getBoundingClientRect === 'function' && cover && typeof cover.getContext === 'function') {
            var query = window.matchMedia('(prefers-reduced-motion: reduce)');
            if (query && typeof query.matches === 'boolean') {
                var settings = makeCoverSettings();
                var gl = null;
                var program = null;
                var locations = null;
                var lastKey = '';
                var failed = null;
                var compile = function (type, source) {
                    var shader = gl.createShader(type);
                    if (shader) {
                        gl.shaderSource(shader, source);
                        gl.compileShader(shader);
                        if (gl.getShaderParameter(shader, gl['COMPILE_STATUS'])) {
                            return shader;
                        } else {
                            gl.deleteShader(shader);
                            return false;
                        };
                    } else {
                        return false;
                    };
                };
                var init = function () {
                    if (program) {
                        return true;
                    } else if (failed) {
                        return false;
                    } else {
                        try {
                            var context = cover.getContext('webgl2', { alpha : true,
                                                                       premultipliedAlpha : true,
                                                                       antialias : false,
                                                                       depth : false,
                                                                       stencil : false
                                                                     });
                            if (context) {
                                gl = context;
                                var vertex = compile(gl['VERTEX_SHADER'], COVERVERTEXSOURCE);
                                var fragment = compile(gl['FRAGMENT_SHADER'], COVERFRAGMENTSOURCE);
                                if (vertex && fragment) {
                                    var prog = gl.createProgram();
                                    if (prog) {
                                        gl.attachShader(prog, vertex);
                                        gl.attachShader(prog, fragment);
                                        gl.linkProgram(prog);
                                        gl.deleteShader(vertex);
                                        gl.deleteShader(fragment);
                                        if (gl.getProgramParameter(prog, gl['LINK_STATUS'])) {
                                            program = prog;
                                            var buffer = gl.createBuffer();
                                            gl.bindBuffer(gl['ARRAY_BUFFER'], buffer);
                                            gl.bufferData(gl['ARRAY_BUFFER'], new Float32Array([-1, -1, 3, -1, -1, 3]), gl['STATIC_DRAW']);
                                            var position = gl.getAttribLocation(program, 'aPosition');
                                            gl.enableVertexAttribArray(position);
                                            gl.vertexAttribPointer(position, 2, gl['FLOAT'], false, 0, 0);
                                            gl.disable(gl['DEPTH_TEST']);
                                            gl.disable(gl['BLEND']);
                                            gl.disable(gl['CULL_FACE']);
                                            locations = { resolution : gl.getUniformLocation(program, 'uResolution'),
                                                       pitch : gl.getUniformLocation(program, 'uPitch'),
                                                       progress : gl.getUniformLocation(program, 'uProgress'),
                                                       steps : gl.getUniformLocation(program, 'uPopSteps'),
                                                       group : gl.getUniformLocation(program, 'uPopGroup'),
                                                       jitter : gl.getUniformLocation(program, 'uPopJitter'),
                                                       blob : gl.getUniformLocation(program, 'uPopBlob'),
                                                       noiseScale : gl.getUniformLocation(program, 'uPopNoiseScale'),
                                                       band : gl.getUniformLocation(program, 'uBand'),
                                                       shrinkSteps : gl.getUniformLocation(program, 'uShrinkSteps'),
                                                       exit : gl.getUniformLocation(program, 'uExit')
                                                     };
                                            __PS_MV_REG = [];
                                            return true;
                                        } else {
                                            failed = true;
                                            __PS_MV_REG = [];
                                            return false;
                                        };
                                    } else {
                                        failed = true;
                                        __PS_MV_REG = [];
                                        return false;
                                    };
                                } else {
                                    failed = true;
                                    __PS_MV_REG = [];
                                    return false;
                                };
                            } else {
                                failed = true;
                                __PS_MV_REG = [];
                                return false;
                            };
                        } catch (error) {
                            failed = true;
                            gl = null;
                            program = null;
                            __PS_MV_REG = [];
                            return false;
                        };
                    };
                };
                var draw = function (time, exitMode) {
                    if (init()) {
                        var rect = cover.getBoundingClientRect();
                        var size = coverCanvasSize(rect.width, rect.height, window.devicePixelRatio, settings.maxDpr);
                        var width6 = size.width;
                        var height7 = size.height;
                        if (cover.width !== width6 || cover.height !== height7) {
                            cover.width = width6;
                            cover.height = height7;
                        };
                        var exitFlag = exitMode ? 1 : 0;
                        var key = coverDrawKey(width6, height7, time, exitMode);
                        if (key !== lastKey) {
                            lastKey = key;
                            var pitch = coverPitch(width6, settings.cellCount);
                            var values = coverUniformValues(settings, time, exitMode, pitch);
                            gl.viewport(0, 0, width6, height7);
                            gl.clearColor(0, 0, 0, 0);
                            gl.clear(gl['COLOR_BUFFER_BIT']);
                            gl.useProgram(program);
                            gl.uniform2f(locations.resolution, width6, height7);
                            gl.uniform1f(locations.pitch, values.pitch);
                            gl.uniform1f(locations.progress, values.progress);
                            gl.uniform1f(locations.exit, values.exit);
                            gl.uniform1f(locations.steps, values.steps);
                            gl.uniform1f(locations.group, values.group);
                            gl.uniform1f(locations.jitter, values.jitter);
                            gl.uniform1f(locations.blob, values.blob);
                            gl.uniform1f(locations.noiseScale, values.noiseScale);
                            gl.uniform1f(locations.band, values.band);
                            gl.uniform1f(locations.shrinkSteps, values.shrinkSteps);
                            __PS_MV_REG = [];
                            return gl.drawArrays(gl['TRIANGLES'], 0, 3);
                        };
                    };
                };
                var deactivate = function () {
                    root.classList.remove('about-ready', 'about-pinned', 'about-revealed');
                    cover.hidden = true;
                    return lastKey = '';
                };
                var sync = function () {
                    if (query.matches) {
                        __PS_MV_REG = [];
                        return deactivate();
                    } else if (failed) {
                        __PS_MV_REG = [];
                        return deactivate();
                    } else if (!init()) {
                        __PS_MV_REG = [];
                        return deactivate();
                    } else {
                        root.classList.add('about-ready');
                        var rect = stage.getBoundingClientRect();
                        var height = window.innerHeight || 1;
                        var pin8 = height * settings.pin;
                        var top9 = rect.top;
                        var next = document.getElementById('media');
                        var nextTop = next ? next.getBoundingClientRect().top : Number['POSITIVE_INFINITY'];
                        if (nextTop <= 0.75) {
                            root.classList.remove('about-pinned', 'about-revealed');
                            cover.hidden = true;
                            __PS_MV_REG = [];
                            return lastKey = '';
                        } else if (top9 > pin8) {
                            root.classList.remove('about-pinned', 'about-revealed');
                            cover.hidden = true;
                            __PS_MV_REG = [];
                            return lastKey = '';
                        } else {
                            root.classList.remove('about-revealed');
                            root.classList.add('about-pinned');
                            var enterT = coverEnterProgress(pin8, top9);
                            if (enterT < 1) {
                                if (cover.hidden) {
                                    cover.hidden = false;
                                    lastKey = '';
                                };
                                __PS_MV_REG = [];
                                return draw(enterT, false);
                            } else {
                                var exitDist = height * settings.exit;
                                if (nextTop > exitDist) {
                                    cover.hidden = true;
                                    __PS_MV_REG = [];
                                    return lastKey = '';
                                } else {
                                    var exitT = coverExitProgress(exitDist, nextTop);
                                    if (cover.hidden) {
                                        cover.hidden = false;
                                        lastKey = '';
                                    };
                                    __PS_MV_REG = [];
                                    return draw(exitT, true);
                                };
                            };
                        };
                    };
                };
                window.addEventListener('scroll', sync);
                window.addEventListener('resize', sync);
                if (typeof query.addEventListener === 'function') {
                    query.addEventListener('change', sync);
                } else {
                    if (typeof query.addListener === 'function') {
                        query.addListener(sync);
                    };
                };
                __PS_MV_REG = [];
                return sync();
            };
        };
    };
};
setupAboutCover();

function setupMedia() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.matchMedia === 'function' && typeof window.addEventListener === 'function') {
        var root = document.documentElement;
        var media = document.getElementById('media');
        var text = document.getElementById('media-look-text');
        var cursor = document.getElementById('media-look-cursor');
        if (root && root.classList && media && text && cursor && typeof media.getBoundingClientRect === 'function') {
            var query = window.matchMedia('(prefers-reduced-motion: reduce)');
            if (query && typeof query.matches === 'boolean') {
                var word = 'Look.';
                var lead = 130;
                var interval = 60;
                var blink = 500;
                var active = false;
                var run = 0;
                var timers = [];
                var cursorTimer = 0;
                var clearTimers = function () {
                    for (var id = null, _js_idx10 = 0; _js_idx10 < timers.length; _js_idx10 += 1) {
                        id = timers[_js_idx10];
                        window.clearTimeout(id);
                    };
                    return timers = [];
                };
                var paint = function (count) {
                    text.textContent = word.slice(0, count);
                    cursor.classList.add('is-typing');
                    window.clearTimeout(cursorTimer);
                    return cursorTimer = window.setTimeout(function () {
                        return cursor.classList.remove('is-typing');
                    }, blink);
                };
                var stop = function () {
                    ++run;
                    clearTimers();
                    window.clearTimeout(cursorTimer);
                    __PS_MV_REG = [];
                    return cursor.classList.remove('is-typing');
                };
                var reset = function () {
                    stop();
                    __PS_MV_REG = [];
                    return text.textContent = '';
                };
                var showStatic = function () {
                    stop();
                    __PS_MV_REG = [];
                    return text.textContent = word;
                };
                var startTyping = function () {
                    stop();
                    ++run;
                    var id = run;
                    paint(0);
                    var schedule = function (i) {
                        return timers.push(window.setTimeout(function () {
                            __PS_MV_REG = [];
                            return id === run ? paint(i) : null;
                        }, lead + (i - 1) * interval));
                    };
                    for (var index = 0; index < word.length; index += 1) {
                        schedule(index + 1);
                    };
                };
                var sync = function () {
                    if (query.matches) {
                        if (active) {
                            active = false;
                            root.classList.remove('media-active');
                        };
                        __PS_MV_REG = [];
                        return showStatic();
                    } else {
                        var mediaActive = media.getBoundingClientRect().top <= 0.75;
                        if (mediaActive !== active) {
                            active = mediaActive;
                            root.classList.toggle('media-active', active);
                            __PS_MV_REG = [];
                            return active ? startTyping() : reset();
                        };
                    };
                };
                window.addEventListener('scroll', sync, { passive : true });
                window.addEventListener('resize', sync);
                if (typeof query.addEventListener === 'function') {
                    query.addEventListener('change', sync);
                } else {
                    if (typeof query.addListener === 'function') {
                        query.addListener(sync);
                    };
                };
                root.classList.add('media-ready');
                if (query.matches) {
                    __PS_MV_REG = [];
                    return showStatic();
                } else {
                    reset();
                    __PS_MV_REG = [];
                    return sync();
                };
            };
        };
    };
};
setupMedia();

function setupHello() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.matchMedia === 'function' && typeof window.addEventListener === 'function') {
        var hello = document.getElementById('hello');
        var line = hello ? hello.querySelector('.hello__line') : null;
        var text = document.getElementById('hello-text');
        var cursor = document.getElementById('hello-cursor');
        var scene = document.getElementById('scene-spacer');
        var media = document.getElementById('media');
        var root = document.documentElement;
        if (hello && line && text && cursor && scene) {
            var query = window.matchMedia('(prefers-reduced-motion: reduce)');
            if (query && typeof query.matches === 'boolean') {
                var settings = makeCoverSettings();
                var word = 'Hello.';
                var lead = 130;
                var interval = 60;
                var blink = 500;
                var started = false;
                var run = 0;
                var timers = [];
                var cursorTimer = 0;
                var shown = -1;
                var clearMask = function () {
                    line.style.webkitMaskImage = '';
                    return line.style.maskImage = '';
                };
                var updateMask = function (progress, reverse) {
                    var width = window.innerWidth || 1;
                    var height = window.innerHeight || 1;
                    var rect = line.getBoundingClientRect();
                    var result = helloMask(settings, progress, reverse, rect, width, height, window.devicePixelRatio);
                    var count11 = result.count;
                    if (count11 === 0) {
                        clearMask();
                        __PS_MV_REG = [];
                        return 0;
                    } else {
                        var url = helloMaskUrl(window.btoa(result.svg));
                        line.style.webkitMaskImage = url;
                        line.style.maskImage = url;
                        line.style.webkitMaskRepeat = 'no-repeat';
                        line.style.maskRepeat = 'no-repeat';
                        line.style.webkitMaskSize = '100% 100%';
                        line.style.maskSize = '100% 100%';
                        line.style.maskMode = 'alpha';
                        __PS_MV_REG = [];
                        return count11;
                    };
                };
                var clearTimers = function () {
                    for (var id = null, _js_idx12 = 0; _js_idx12 < timers.length; _js_idx12 += 1) {
                        id = timers[_js_idx12];
                        window.clearTimeout(id);
                    };
                    return timers = [];
                };
                var clearClip = function () {
                    hello.style.clipPath = '';
                    return hello.style.webkitClipPath = '';
                };
                var paint = function (count) {
                    if (count !== shown) {
                        shown = count;
                        text.textContent = word.slice(0, count);
                    };
                    cursor.classList.add('is-typing');
                    window.clearTimeout(cursorTimer);
                    return cursorTimer = window.setTimeout(function () {
                        return cursor.classList.remove('is-typing');
                    }, blink);
                };
                var reset = function () {
                    ++run;
                    clearTimers();
                    window.clearTimeout(cursorTimer);
                    started = false;
                    shown = -1;
                    text.textContent = '';
                    cursor.classList.remove('is-typing');
                    clearMask();
                    __PS_MV_REG = [];
                    return clearClip();
                };
                var start = function () {
                    clearTimers();
                    window.clearTimeout(cursorTimer);
                    ++run;
                    var id = run;
                    started = true;
                    paint(0);
                    var schedule = function (i) {
                        return timers.push(window.setTimeout(function () {
                            __PS_MV_REG = [];
                            return id === run ? paint(i) : null;
                        }, lead + (i - 1) * interval));
                    };
                    for (var index = 0; index < word.length; index += 1) {
                        schedule(index + 1);
                    };
                };
                var showFullHello = function () {
                    ++run;
                    clearTimers();
                    window.clearTimeout(cursorTimer);
                    started = true;
                    shown = word.length;
                    text.textContent = word;
                    __PS_MV_REG = [];
                    return cursor.classList.remove('is-typing');
                };
                var sync = function () {
                    if (query.matches) {
                        if (started || shown !== -1 || !hello.hidden) {
                            reset();
                        };
                        hello.hidden = true;
                        clearMask();
                        __PS_MV_REG = [];
                        return clearClip();
                    } else {
                        var height = window.innerHeight || 1;
                        var length = Math.max(1, scene.offsetHeight - height);
                        var raw = Math.max(0, (window.scrollY || 0) / length);
                        var mediaReady = root.classList.contains('media-ready');
                        var mediaTop = media && typeof media.getBoundingClientRect === 'function' ? media.getBoundingClientRect().top : Number['POSITIVE_INFINITY'];
                        if (mediaReady && mediaTop <= 0.75) {
                            if (started || shown !== -1) {
                                reset();
                            };
                            hello.hidden = true;
                            clearMask();
                            __PS_MV_REG = [];
                            return clearClip();
                        } else if (raw < settings.helloStart) {
                            if (started || shown !== -1) {
                                reset();
                            };
                            hello.hidden = true;
                            clearMask();
                            __PS_MV_REG = [];
                            return clearClip();
                        } else if (raw < 1) {
                            if (!started) {
                                start();
                            };
                            hello.hidden = false;
                            clearMask();
                            __PS_MV_REG = [];
                            return clearClip();
                        } else {
                            var exitDist = height * settings.exit;
                            if (mediaReady && mediaTop > 0.75 && mediaTop < exitDist) {
                                if (!started || shown !== word.length) {
                                    showFullHello();
                                };
                                clearClip();
                                hello.hidden = false;
                                var count = updateMask(helloExitProgress(exitDist, mediaTop), true);
                                __PS_MV_REG = [];
                                return count === 0 ? (hello.hidden = true) : null;
                            } else {
                                clearClip();
                                if (!started) {
                                    hello.hidden = true;
                                    __PS_MV_REG = [];
                                    return clearMask();
                                } else {
                                    var wipeT = helloWipeProgress(raw, settings);
                                    if (wipeT <= 0) {
                                        hello.hidden = false;
                                        __PS_MV_REG = [];
                                        return clearMask();
                                    } else if (wipeT >= 1) {
                                        hello.hidden = true;
                                        __PS_MV_REG = [];
                                        return clearMask();
                                    } else {
                                        hello.hidden = false;
                                        var count13 = updateMask(wipeT, false);
                                        __PS_MV_REG = [];
                                        return count13 === 0 ? (hello.hidden = true) : null;
                                    };
                                };
                            };
                        };
                    };
                };
                window.addEventListener('scroll', sync);
                window.addEventListener('resize', sync);
                if (typeof query.addEventListener === 'function') {
                    query.addEventListener('change', sync);
                } else {
                    if (typeof query.addListener === 'function') {
                        query.addListener(sync);
                    };
                };
                __PS_MV_REG = [];
                return sync();
            };
        };
    };
};
setupHello();

function setupWheelScroll() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.addEventListener === 'function' && typeof window.matchMedia === 'function' && typeof window.requestAnimationFrame === 'function') {
        var query = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (query && typeof query.matches === 'boolean') {
            var tau = 0.12;
            var linePx = 32;
            var target = 0;
            var current = 0;
            var frame = 0;
            var lastTime = 0;
            var maxScroll = function () {
                __PS_MV_REG = [];
                return Math.max(0, document.documentElement.scrollHeight - (window.innerHeight || 1));
            };
            var write = function (y) {
                try {
                    return window.scrollTo({ top : y,
                                             left : window.scrollX || 0,
                                             behavior : 'instant'
                                           });
                } catch (error) {
                    return window.scrollTo(0, y);
                };
            };
            var stop = function () {
                if (frame !== 0) {
                    window.cancelAnimationFrame(frame);
                    frame = 0;
                    return document.documentElement.style.scrollBehavior = '';
                };
            };
            var cancel = function () {
                stop();
                current = window.scrollY || 0;
                __PS_MV_REG = [];
                return target = current;
            };
            var tick = function (now) {
                frame = 0;
                var dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
                lastTime = now;
                target = Math.min(target, maxScroll());
                var k = 1 - Math.exp(-(dt / tau));
                current += (target - current) * k;
                if (Math.abs(target - current) < 0.35) {
                    current = target;
                };
                write(current);
                __PS_MV_REG = [];
                return current !== target ? (frame = window.requestAnimationFrame(tick)) : (document.documentElement.style.scrollBehavior = '');
            };
            var start = function () {
                if (!frame) {
                    document.documentElement.style.scrollBehavior = 'auto';
                    lastTime = performance.now();
                    return frame = window.requestAnimationFrame(tick);
                };
            };
            window.addEventListener('wheel', function (event) {
                if (!(query.matches || event.ctrlKey)) {
                    var dy = event.deltaY;
                    var dx = event.deltaX;
                    if (dy && Math.abs(dy) > Math.abs(dx)) {
                        event.preventDefault();
                        var unit = event.deltaMode === 1 ? linePx : (event.deltaMode === 2 ? window.innerHeight || 1 : 1);
                        if (!frame) {
                            current = window.scrollY || 0;
                            target = current;
                        };
                        target = Math.max(0, Math.min(maxScroll(), target + dy * unit));
                        __PS_MV_REG = [];
                        return start();
                    };
                };
            }, { passive : false });
            window.addEventListener('keydown', cancel, { passive : true });
            window.addEventListener('pointerdown', cancel, { passive : true, capture : true });
            window.addEventListener('touchstart', cancel, { passive : true, capture : true });
            window.addEventListener('resize', cancel);
            if (typeof query.addEventListener === 'function') {
                return query.addEventListener('change', cancel);
            } else {
                return typeof query.addListener === 'function' ? query.addListener(cancel) : null;
            };
        };
    };
};
setupWheelScroll();

