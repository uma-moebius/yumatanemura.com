function clamp(value, low, high) {
    __PS_MV_REG = [];
    return Math.min(Math.max(value, low), high);
};
function smoothStep(edge0, edge1, value) {
    var ratio = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    __PS_MV_REG = [];
    return ratio * ratio * (3 - 2 * ratio);
};
function multiply(a, b) {
    var out = new Float32Array(16);
    for (var column = 0; column < 4; column += 1) {
        for (var row = 0; row < 4; row += 1) {
            var sum = 0;
            for (var k = 0; k < 4; k += 1) {
                sum += a[k * 4 + row] * b[column * 4 + k];
            };
            out[column * 4 + row] = sum;
        };
    };
    __PS_MV_REG = [];
    return out;
};
function perspective(fieldOfView, aspect, near, far) {
    var f = 1 / Math.tan(fieldOfView / 2);
    __PS_MV_REG = [];
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
};
function normalize(vector) {
    var length = Math.hypot(vector[0], vector[1], vector[2]);
    return vector.map(function (value) {
        return value / length;
    });
};
function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
};
function dotProduct(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
};
function lookAt(eye, target, up) {
    var z = normalize([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
    var x = normalize(cross(up, z));
    var y = cross(z, x);
    __PS_MV_REG = [];
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dotProduct(x, eye), -dotProduct(y, eye), -dotProduct(z, eye), 1]);
};
function translation(x, y, z) {
    __PS_MV_REG = [];
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
};
function scaling(factor) {
    __PS_MV_REG = [];
    return new Float32Array([factor, 0, 0, 0, 0, factor, 0, 0, 0, 0, factor, 0, 0, 0, 0, 1]);
};
function rotationX(angle) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    __PS_MV_REG = [];
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
};
function rotationY(angle) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    __PS_MV_REG = [];
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
};
function axisAngleQuaternion(axis, angle) {
    var half = angle / 2;
    var s = Math.sin(angle / 2);
    __PS_MV_REG = [];
    return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(half)];
};
function quaternionMultiply(a, b) {
    return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] + -(a[2] * b[1]), a[3] * b[1] + -(a[0] * b[2]) + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] + -(a[1] * b[0]) + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
};
function quaternionMatrix(q) {
    var x = q[0];
    var y = q[1];
    var z = q[2];
    var w = q[3];
    __PS_MV_REG = [];
    return new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1]);
};

function makeSettings() {
    return { scene : { divisions : 5,
                       light : [0.45, 0.75, 0.5],
                       ambient : 0.45,
                       diffuse : 0.55,
                       fov : 0.7853982,
                       baseDistance : 5.0,
                       cameraSpread : 0.15,
                       solidBelow : 0.03,
                       rotation : { baseYaw : 0.46,
                                    baseTilt : 0.3,
                                    baseRoll : 0.04,
                                    swayYaw : 0.035,
                                    swayTilt : 0.015,
                                    swayPeriod : 12
                                  },
                       morph : { linesStart : 0.03,
                                 linesEnd : 0.22,
                                 spreadStart : 0.15,
                                 spreadEnd : 0.7,
                                 shrink : 0.07,
                                 push : 1.8,
                                 drift : 0.45
                               },
                       shatter : { jitter : 0.8,
                                   spin : 0.6,
                                   spinRange : 1.0,
                                   twistRange : 3.1415927
                                 },
                       erosion : { start : 0.18,
                                   end : 0.82,
                                   duration : 0.5,
                                   jitter : 0.6,
                                   release : 0.2,
                                   shrink : 0.4,
                                   spin : 1.2
                                 }
                     }, post : { cellCount : 128,
                                 gridAngle : 45,
                                 blurRadius : 0.35,
                                 black : 0,
                                 white : 1,
                                 ragged : 1.5,
                                 dust : 0,
                                 dropout : 0.03,
                                 popJitter : 0.35,
                                 popReach : 0.95,
                                 popSteps : 20,
                                 popGroup : 2,
                                 popBlob : 0.3,
                                 popNoiseScale : 0.06,
                                 paper : [1, 1, 1],
                                 ink : [0.07, 0.07, 0.09]
                               } };
};

function ratioStage(ratio) {
    return { kind : 'ratio', ratio : ratio };
};
function gridStage(angle) {
    return { kind : 'grid', angle : angle };
};
function stageKey(stage, mipmaps) {
    return stage.kind + (stage.kind === 'grid' ? '' : stage.ratio.toString()) + (mipmaps ? '-mip' : '-plain');
};
function pitchFor(width, cellCount) {
    __PS_MV_REG = [];
    return Math.max(1, Math.floor(width / Math.max(cellCount, 1) + 0.5));
};
function stageSize(stage, width, height, pitch) {
    if (stage.kind === 'grid') {
        var angle1 = stage.angle;
        var cosine = Math.abs(Math.cos(angle1));
        var sine = Math.abs(Math.sin(angle1));
        var halfWidth = Math.ceil((width * cosine + height * sine) / (2 * pitch));
        var halfHeight = Math.ceil((width * sine + height * cosine) / (2 * pitch));
        __PS_MV_REG = [];
        return { width : 2 * halfWidth, height : 2 * halfHeight };
    } else {
        var ratio2 = stage.ratio;
        __PS_MV_REG = [];
        return { width : Math.max(1, Math.floor(width * ratio2 + 0.5)), height : Math.max(1, Math.floor(height * ratio2 + 0.5)) };
    };
};

var SCENEVERTEXSOURCE = 'attribute vec3 aPosition;\nattribute vec3 aNormal;\nattribute vec3 aColor;\nuniform mat4 uViewProjection;\nuniform mat4 uModel;\nvarying vec3 vNormal;\nvarying vec3 vColor;\nvoid main() {\n  vNormal = (uModel * vec4(aNormal, 0.0)).xyz;\n  vColor = aColor;\n  gl_Position = uViewProjection * uModel * vec4(aPosition, 1.0);\n}';
var SCENEFRAGMENTSOURCE = 'precision highp float;\nvarying vec3 vNormal;\nvarying vec3 vColor;\nuniform vec3 uLightDirection;\nuniform float uAmbient;\nuniform float uDiffuse;\n\nvoid main() {\n  vec3 normal = normalize(vNormal);\n  float light = max(dot(normal, normalize(uLightDirection)), 0.0);\n  gl_FragColor = vec4(vColor * (uAmbient + uDiffuse * light), 1.0);\n}';
var POSTVERTEXSOURCE = 'attribute vec2 aPosition;\nvarying vec2 vUv;\nvoid main() {\n  vUv = aPosition * 0.5 + 0.5;\n  gl_Position = vec4(aPosition, 0.0, 1.0);\n}';
var TONEFRAGMENTSOURCE = 'precision highp float;\nvarying vec2 vUv;\nuniform sampler2D uScene;\nuniform vec2 uResolution;\nuniform vec2 uDirection;\nuniform float uPitch;\nuniform float uBlurRadius;\nuniform float uBlack;\nuniform float uWhite;\nuniform float uLevels;\n\nfloat luminance(vec3 color) {\n  return dot(color, vec3(0.2126, 0.7152, 0.0722));\n}\n\nvec4 sampleTone(vec2 uv) {\n  vec4 color = texture2D(uScene, uv);\n  if (uLevels < 0.5) {\n    return color;\n  }\n  float span = max(uWhite - uBlack, 0.0001);\n  float tone = clamp((luminance(color.rgb) - uBlack) / span, 0.0, 1.0);\n  float ink = tone * color.a;\n  return vec4(ink, ink, ink, color.a);\n}\n\nvoid main() {\n  float sigma = max(uBlurRadius * uPitch, 0.0);\n  vec2 offsetStep = uDirection * (sigma / 4.0) / uResolution;\n  vec4 sum = sampleTone(vUv) * 0.227027;\n  sum += (sampleTone(vUv + offsetStep) + sampleTone(vUv - offsetStep)) * 0.1945946;\n  sum += (sampleTone(vUv + offsetStep * 2.0) + sampleTone(vUv - offsetStep * 2.0)) * 0.1216216;\n  sum += (sampleTone(vUv + offsetStep * 3.0) + sampleTone(vUv - offsetStep * 3.0)) * 0.054054;\n  sum += (sampleTone(vUv + offsetStep * 4.0) + sampleTone(vUv - offsetStep * 4.0)) * 0.016216;\n  gl_FragColor = sum;\n}';
var CELLFRAGMENTSOURCE = 'precision highp float;\nvarying vec2 vUv;\nuniform sampler2D uScene;\nuniform vec2 uResolution;\nuniform vec2 uInputResolution;\nuniform float uPitch;\nuniform float uGridAngle;\nuniform float uProgress;\nuniform vec2 uPopRange;\nuniform float uPopJitter;\nuniform float uPopReach;\nuniform float uPopSteps;\nuniform float uPopGroup;\nuniform float uPopBlob;\nuniform float uPopNoiseScale;\n\nfloat popHash(vec2 p) {\n  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);\n}\n\nfloat popNoise(vec2 p) {\n  vec2 i = floor(p);\n  vec2 f = fract(p);\n  vec2 u = f * f * (3.0 - 2.0 * f);\n  float n00 = popHash(i);\n  float n10 = popHash(i + vec2(1.0, 0.0));\n  float n01 = popHash(i + vec2(0.0, 1.0));\n  float n11 = popHash(i + vec2(1.0, 1.0));\n  return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y);\n}\n\nvoid main() {\n  float angle = radians(uGridAngle);\n  float c = cos(angle);\n  float s = sin(angle);\n  vec2 halfGrid = uResolution * 0.5;\n  vec2 index = floor(vUv * uResolution);\n  vec2 q = index - halfGrid + 0.5;\n  vec2 point = uInputResolution * 0.5 + uPitch * vec2(c * q.x - s * q.y,\n                                                      s * q.x + c * q.y);\n  vec4 color = texture2D(uScene, point / uInputResolution);\n  float coverage = color.a;\n  float tone = coverage > 0.0001 ? color.r / coverage : 0.0;\n  float reach = 0.5 * min(uInputResolution.x, uInputResolution.y) * uPopReach;\n  float group = max(uPopGroup, 1.0);\n  vec2 groupId = floor(index / group);\n  vec2 groupCenter = (groupId + 0.5) * group - halfGrid;\n  float radial = clamp(uPitch * length(groupCenter) / reach, 0.0, 1.0);\n  float h = popHash(groupId + vec2(17.0, 31.0));\n  float blob = popNoise(groupCenter * uPopNoiseScale + vec2(7.3, 4.1));\n  float base = mix(1.0 - radial, blob, uPopBlob);\n  float rank = mix(base, h, uPopJitter);\n  float stepped = (floor(rank * uPopSteps) + 1.0) / uPopSteps;\n  float cutoff = mix(uPopRange.x, uPopRange.y, clamp(stepped, 0.0, 1.0));\n  float alive = 1.0 - step(cutoff, uProgress);\n  gl_FragColor = vec4(tone, 0.0, 0.0, coverage * alive);\n}';
var HALFTONEFRAGMENTSOURCE = 'precision highp float;\nvarying vec2 vUv;\nuniform sampler2D uScene;\nuniform vec2 uResolution;\nuniform vec2 uInputResolution;\nuniform float uPitch;\nuniform float uGridAngle;\nuniform vec3 uPaper;\nuniform vec3 uInk;\n\nfloat radiusCurve(float darkness) {\n  float d = clamp(darkness, 0.0, 1.0);\n  float coefficient = d < 0.70\n    ? 0.5\n    : mix(0.5, 0.7071, smoothstep(0.70, 1.0, d));\n  return coefficient * sqrt(d);\n}\n\nvoid main() {\n  vec2 screen = uResolution;\n  vec2 grid = uInputResolution;\n  vec2 halfGrid = grid * 0.5;\n  float angle = radians(uGridAngle);\n  float c = cos(angle);\n  float s = sin(angle);\n\n  vec2 pixel = floor(vUv * screen) + 0.5;\n  vec2 offset = pixel - screen * 0.5;\n  vec2 q = vec2(c * offset.x + s * offset.y,\n                -s * offset.x + c * offset.y) / uPitch;\n  vec2 cell = floor(q);\n  vec2 index = cell + halfGrid;\n  vec3 color = uPaper;\n\n  if (index.x >= 0.0 && index.y >= 0.0 && index.x < grid.x && index.y < grid.y) {\n    vec4 cellColor = texture2D(uScene, (index + 0.5) / grid);\n    float coverage = step(0.5, cellColor.a);\n    float darkness = clamp(1.0 - cellColor.r, 0.0, 1.0);\n    float radius = floor(radiusCurve(darkness) * uPitch + 0.5);\n    vec2 centerQ = cell + 0.5;\n    vec2 center = screen * 0.5 + uPitch * vec2(c * centerQ.x - s * centerQ.y,\n                                               s * centerQ.x + c * centerQ.y);\n    vec2 centerPixel = floor(center) + 0.5;\n    float dotMask = step(length(pixel - centerPixel), radius);\n    color = mix(uPaper, uInk, dotMask * coverage);\n  }\n\n  gl_FragColor = vec4(color, 1.0);\n}';
var GRAINFRAGMENTSOURCE = 'precision highp float;\nvarying vec2 vUv;\nuniform sampler2D uScene;\nuniform vec2 uResolution;\nuniform float uRagged;\nuniform float uDust;\nuniform float uDropout;\nuniform vec3 uPaper;\nuniform vec3 uInk;\n\nfloat hash(vec2 p) {\n  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);\n}\n\nvoid main() {\n  vec2 pixel = floor(vUv * uResolution);\n  vec2 jitter = (vec2(hash(pixel), hash(pixel + vec2(71.3, 13.7))) - 0.5) * uRagged;\n  vec4 sampled = texture2D(uScene, (pixel + 0.5 + jitter) / uResolution);\n  float noise = hash(pixel + 19.1);\n  bool ink = sampled.r < 0.5;\n  if (!ink && noise < uDust) {\n    ink = true;\n  }\n  if (ink && noise < uDropout) {\n    ink = false;\n  }\n  gl_FragColor = vec4(ink ? uInk : uPaper, 1.0);\n}';

var FACES = [{ normal : [1, 0, 0],
               color : [0.96, 0.65, 0.4],
               corners : [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]
             }, { normal : [-1, 0, 0],
                  color : [0.52, 0.7, 0.95],
                  corners : [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]
                }, { normal : [0, 1, 0],
                     color : [0.98, 0.86, 0.55],
                     corners : [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]
                   }, { normal : [0, -1, 0],
                        color : [0.45, 0.6, 0.82],
                        corners : [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]
                      }, { normal : [0, 0, 1],
                           color : [0.7, 0.89, 0.74],
                           corners : [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]
                         }, { normal : [0, 0, -1],
                              color : [0.83, 0.62, 0.86],
                              corners : [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]
                            }];
function hashRandom(seed) {
    var value = Math.sin(seed * 12.9898 + 78.233) * 43758.547;
    __PS_MV_REG = [];
    return value - Math.floor(value);
};
function mix(a, b, t) {
    return a + (b - a) * true;
};
function valueNoise(x, y, z) {
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var iz = Math.floor(z);
    var fx = x - ix;
    var fy = y - iy;
    var fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx);
    var uy = fy * fy * (3 - 2 * fy);
    var uz = fz * fz * (3 - 2 * fz);
    var hash = function (dx, dy, dz) {
        __PS_MV_REG = [];
        return hashRandom((ix + dx) * 127.1 + (iy + dy) * 311.7 + (iz + dz) * 74.7);
    };
    var n000 = hash(0, 0, 0);
    var n100 = hash(1, 0, 0);
    var n010 = hash(0, 1, 0);
    var n110 = hash(1, 1, 0);
    var n001 = hash(0, 0, 1);
    var n101 = hash(1, 0, 1);
    var n011 = hash(0, 1, 1);
    var n111 = hash(1, 1, 1);
    __PS_MV_REG = [];
    return mix(mix(mix(n000, n100, ux), mix(n010, n110, ux), uy), mix(mix(n001, n101, ux), mix(n011, n111, ux), uy), uz);
};
function buildGeometry() {
    var positions = [];
    var normals = [];
    var colors = [];
    var indices = [];
    for (var faceIndex = 0; faceIndex < FACES.length; faceIndex += 1) {
        var face = FACES[faceIndex];
        for (var cornerIndex = 0; cornerIndex < face.corners.length; cornerIndex += 1) {
            var corner = face.corners[cornerIndex];
            positions.push(corner[0], corner[1], corner[2]);
            normals.push(face.normal[0], face.normal[1], face.normal[2]);
            colors.push(face.color[0], face.color[1], face.color[2]);
        };
        var base = faceIndex * 4;
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    return { positions : positions,
             normals : normals,
             colors : colors,
             indices : indices
           };
};
function buildCells(divisions, shatter) {
    var cellSize = 2 / divisions;
    var jitter3 = shatter.jitter;
    var spin4 = shatter.spin;
    var spinRange5 = shatter.spinRange;
    var twistRange6 = shatter.twistRange;
    var cells = [];
    for (var x = 0; x < divisions; x += 1) {
        for (var y = 0; y < divisions; y += 1) {
            for (var z = 0; z < divisions; z += 1) {
                var index = cells.length;
                var center = [-1 + cellSize * (x + 0.5), -1 + cellSize * (y + 0.5), -1 + cellSize * (z + 0.5)];
                var phase = hashRandom(index * 13 + 3);
                var direction = normalize([center[0] * 2.0 + (hashRandom(index * 7 + 1) - 0.5) * jitter3, center[1] * 2.0 + (hashRandom(index * 7 + 2) - 0.5) * jitter3, center[2] * 2.0 + (hashRandom(index * 7 + 3) - 0.5) * jitter3]);
                cells.push({ center : center,
                             direction : direction,
                             phase : phase,
                             spin : spin4 + hashRandom(index * 5 + 1) * spinRange5,
                             twist : (hashRandom(index * 5 + 2) - 0.5) * twistRange6
                           });
            };
        };
    };
    __PS_MV_REG = [];
    return cells;
};
function autoRotation(seconds, rotation) {
    var sway = Math.sin((seconds / rotation.swayPeriod) * 6.2831855);
    var yaw = rotation.baseYaw + rotation.swayYaw * sway;
    var tilt = rotation.baseTilt + rotation.swayTilt * sway;
    __PS_MV_REG = [];
    return quaternionMatrix(quaternionMultiply(quaternionMultiply(axisAngleQuaternion([0, 1, 0], yaw), axisAngleQuaternion([1, 0, 0], tilt)), axisAngleQuaternion([0, 0, 1], rotation.baseRoll)));
};
function cellDepth(center, divisions) {
    var extent = Math.max(Math.abs(center[0]), Math.abs(center[1]), Math.abs(center[2]));
    var reach = 1 - 1 / divisions;
    __PS_MV_REG = [];
    return clamp(1 - extent / reach, 0, 1);
};
function cellOnsetBlend(cell, divisions, erosion) {
    var center7 = cell.center;
    var jitter8 = erosion.jitter;
    var depth = cellDepth(center7, divisions);
    var grain = valueNoise(center7[0] * 1.7 + 3.1, center7[1] * 1.7 + 5.7, center7[2] * 1.7 + 1.3);
    var phase9 = cell.phase;
    __PS_MV_REG = [];
    return (1 - jitter8) * depth + jitter8 * (0.75 * grain + 0.25 * phase9);
};
function cellOnsetScale(cells, divisions, erosion) {
    var maxBlend = 0;
    for (var index = 0; index < cells.length; index += 1) {
        maxBlend = Math.max(maxBlend, cellOnsetBlend(cells[index], divisions, erosion));
    };
    __PS_MV_REG = [];
    return maxBlend > 0 ? (1 - erosion.duration) / maxBlend : 0;
};
function cellOnset(cell, divisions, erosion, scale) {
    __PS_MV_REG = [];
    return scale * cellOnsetBlend(cell, divisions, erosion);
};
function cellDecay(onset, erode, duration) {
    __PS_MV_REG = [];
    return clamp((erode - onset) / duration, 0, 1);
};
function sceneParameters(progress, scene, onsetScale) {
    var morph10 = scene.morph;
    var erosion11 = scene.erosion;
    var lines = smoothStep(morph10.linesStart, morph10.linesEnd, progress);
    var spread = smoothStep(morph10.spreadStart, morph10.spreadEnd, progress);
    var erode = smoothStep(erosion11.start, erosion11.end, progress);
    __PS_MV_REG = [];
    return { lines : lines,
             spread : spread,
             scale : (1 / scene.divisions) * (1 - morph10.shrink * lines),
             pushFactor : morph10.push * spread,
             drift : morph10.drift * spread * spread,
             erode : erode,
             erosion : erosion11,
             divisions : scene.divisions,
             onsetScale : onsetScale
           };
};
function cellModel(cell, group, parameters) {
    var amount = parameters.spread;
    var erosion12 = parameters.erosion;
    var pushFactor13 = parameters.pushFactor;
    var drift14 = parameters.drift;
    var onset = cellOnset(cell, parameters.divisions, erosion12, parameters.onsetScale);
    var decay = cellDecay(onset, parameters.erode, erosion12.duration);
    var release = smoothStep(0, 1, decay);
    var center15 = cell.center;
    var direction16 = cell.direction;
    var push = drift14 + erosion12.release * release;
    var position = translation(center15[0] * (1 + pushFactor13) + direction16[0] * push, center15[1] * (1 + pushFactor13) + direction16[1] * push, center15[2] * (1 + pushFactor13) + direction16[2] * push);
    var spin17 = multiply(rotationY(cell.twist * amount), rotationX(cell.spin * amount + erosion12.spin * release));
    var scale18 = parameters.scale * (1 - erosion12.shrink * release);
    __PS_MV_REG = [];
    return multiply(group, multiply(position, multiply(spin17, scaling(scale18))));
};
function cellModels(cells, group, parameters) {
    var models = [];
    for (var index = 0; index < cells.length; index += 1) {
        models.push(cellModel(cells[index], group, parameters));
    };
    __PS_MV_REG = [];
    return models;
};
function sceneDescription(seconds, progress, width, height, world) {
    var scene19 = world.scene;
    var onsetScale = cellOnsetScale(world.cells, scene19.divisions, scene19.erosion);
    var parameters = sceneParameters(progress, scene19, onsetScale);
    var spread20 = parameters.spread;
    var aspect = width / height;
    var baseDistance21 = aspect < 1 ? scene19.baseDistance / aspect : scene19.baseDistance;
    var distance = baseDistance21 * (1 + scene19.cameraSpread * spread20);
    var projection = perspective(scene19.fov, aspect, 0.1, 100);
    var view = lookAt([0, 0, distance], [0, 0, 0], [0, 1, 0]);
    var group = autoRotation(seconds, scene19.rotation);
    var solid = progress < scene19.solidBelow;
    var models = solid ? [group] : cellModels(world.cells, group, parameters);
    __PS_MV_REG = [];
    return { viewProjection : multiply(projection, view), models : models };
};

function halftonePasses(settings) {
    var post22 = settings.post;
    var erosion23 = settings.scene.erosion;
    var angle = post22.gridAngle * (3.1415927 / 180);
    __PS_MV_REG = [];
    return [{ fragment : TONEFRAGMENTSOURCE,
              stage : ratioStage(1),
              mipmaps : null,
              uniforms : { 'uDirection' : [1, 0],
                           'uLevels' : 1,
                           'uBlurRadius' : post22.blurRadius,
                           'uBlack' : post22.black,
                           'uWhite' : post22.white
                         }
            }, { fragment : TONEFRAGMENTSOURCE,
                 stage : ratioStage(1),
                 mipmaps : null,
                 uniforms : { 'uDirection' : [0, 1],
                              'uLevels' : 0,
                              'uBlurRadius' : post22.blurRadius
                            }
               }, { fragment : CELLFRAGMENTSOURCE,
                    stage : gridStage(angle),
                    mipmaps : null,
                    uniforms : { 'uGridAngle' : post22.gridAngle,
                                 'uPopRange' : [erosion23.start, erosion23.end],
                                 'uPopJitter' : post22.popJitter,
                                 'uPopReach' : post22.popReach,
                                 'uPopSteps' : post22.popSteps,
                                 'uPopGroup' : post22.popGroup,
                                 'uPopBlob' : post22.popBlob,
                                 'uPopNoiseScale' : post22.popNoiseScale
                               }
                  }, { fragment : HALFTONEFRAGMENTSOURCE,
                       stage : ratioStage(1),
                       mipmaps : null,
                       uniforms : { 'uGridAngle' : post22.gridAngle,
                                    'uPaper' : post22.paper,
                                    'uInk' : post22.ink
                                  }
                     }, { fragment : GRAINFRAGMENTSOURCE,
                          stage : ratioStage(1),
                          mipmaps : null,
                          uniforms : { 'uRagged' : post22.ragged,
                                       'uDust' : post22.dust,
                                       'uDropout' : post22.dropout,
                                       'uPaper' : post22.paper,
                                       'uInk' : post22.ink
                                     }
                        }];
};

function compileShader(gl, type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl['COMPILE_STATUS'])) {
        return shader;
    } else {
        throw new Error(gl.getShaderInfoLog(shader));
    };
};
function makeProgram(gl, vertexSource, fragmentSource) {
    var program = gl.createProgram();
    var vertex = compileShader(gl, gl['VERTEX_SHADER'], vertexSource);
    var fragment = compileShader(gl, gl['FRAGMENT_SHADER'], fragmentSource);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl['LINK_STATUS'])) {
        __PS_MV_REG = [];
        return program;
    } else {
        throw new Error(gl.getProgramInfoLog(program));
    };
};
function makeBuffer(gl, target, data) {
    var buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl['STATIC_DRAW']);
    return buffer;
};
function makeMesh(gl, geometry) {
    var arrayBuffer = gl['ARRAY_BUFFER'];
    var elementArrayBuffer = gl['ELEMENT_ARRAY_BUFFER'];
    var indices24 = geometry.indices;
    __PS_MV_REG = [];
    return { position : makeBuffer(gl, arrayBuffer, new Float32Array(geometry.positions)),
             normal : makeBuffer(gl, arrayBuffer, new Float32Array(geometry.normals)),
             color : makeBuffer(gl, arrayBuffer, new Float32Array(geometry.colors)),
             index : makeBuffer(gl, elementArrayBuffer, new Uint16Array(indices24)),
             count : indices24.length
           };
};
function bindAttribute(gl, program, buffer, name, size) {
    var location = gl.getAttribLocation(program, name);
    if (location >= 0) {
        gl.bindBuffer(gl['ARRAY_BUFFER'], buffer);
        gl.enableVertexAttribArray(location);
        return gl.vertexAttribPointer(location, size, gl['FLOAT'], null, 0, 0);
    };
};
function bindMesh(gl, program, mesh) {
    bindAttribute(gl, program, mesh.position, 'aPosition', 3);
    bindAttribute(gl, program, mesh.normal, 'aNormal', 3);
    bindAttribute(gl, program, mesh.color, 'aColor', 3);
    __PS_MV_REG = [];
    return gl.bindBuffer(gl['ELEMENT_ARRAY_BUFFER'], mesh.index);
};
function makeQuad(gl) {
    __PS_MV_REG = [];
    return { position : makeBuffer(gl, gl['ARRAY_BUFFER'], new Float32Array([-1, -1, 3, -1, -1, 3])) };
};
function makeSceneProgram(gl, settings) {
    var scene25 = settings.scene;
    var program = makeProgram(gl, SCENEVERTEXSOURCE, SCENEFRAGMENTSOURCE);
    gl.useProgram(program);
    gl.uniform3fv(gl.getUniformLocation(program, 'uLightDirection'), new Float32Array(scene25.light));
    gl.uniform1f(gl.getUniformLocation(program, 'uAmbient'), scene25.ambient);
    gl.uniform1f(gl.getUniformLocation(program, 'uDiffuse'), scene25.diffuse);
    __PS_MV_REG = [];
    return { program : program,
             viewProjection : gl.getUniformLocation(program, 'uViewProjection'),
             model : gl.getUniformLocation(program, 'uModel')
           };
};
function makeTarget(gl, width, height, depthp, mipmaps) {
    var textureTarget = gl['TEXTURE_2D'];
    var rgba = gl['RGBA'];
    var unsignedByte = gl['UNSIGNED_BYTE'];
    var linear = gl['LINEAR'];
    var mipmapFilter = gl['LINEAR_MIPMAP_LINEAR'];
    var clampToEdge = gl['CLAMP_TO_EDGE'];
    var minFilter = gl['TEXTURE_MIN_FILTER'];
    var magFilter = gl['TEXTURE_MAG_FILTER'];
    var wrapS = gl['TEXTURE_WRAP_S'];
    var wrapT = gl['TEXTURE_WRAP_T'];
    var renderbufferTarget = gl['RENDERBUFFER'];
    var depthComponent = gl['DEPTH_COMPONENT16'];
    var framebufferTarget = gl['FRAMEBUFFER'];
    var colorAttachment = gl['COLOR_ATTACHMENT0'];
    var depthAttachment = gl['DEPTH_ATTACHMENT'];
    var complete = gl['FRAMEBUFFER_COMPLETE'];
    var texture = gl.createTexture();
    var depth = null;
    var framebuffer = gl.createFramebuffer();
    gl.bindTexture(textureTarget, texture);
    gl.texParameteri(textureTarget, minFilter, mipmaps ? mipmapFilter : linear);
    gl.texParameteri(textureTarget, magFilter, linear);
    gl.texParameteri(textureTarget, wrapS, clampToEdge);
    gl.texParameteri(textureTarget, wrapT, clampToEdge);
    gl.texImage2D(textureTarget, 0, rgba, width, height, 0, rgba, unsignedByte, null);
    gl.bindFramebuffer(framebufferTarget, framebuffer);
    gl.framebufferTexture2D(framebufferTarget, colorAttachment, textureTarget, texture, 0);
    if (depthp) {
        depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(renderbufferTarget, depth);
        gl.renderbufferStorage(renderbufferTarget, depthComponent, width, height);
        gl.framebufferRenderbuffer(framebufferTarget, depthAttachment, renderbufferTarget, depth);
    };
    if (gl.checkFramebufferStatus(framebufferTarget) !== complete) {
        throw new Error('Framebuffer is incomplete.');
    };
    gl.bindFramebuffer(framebufferTarget, null);
    __PS_MV_REG = [];
    return { texture : texture,
             depth : depth,
             framebuffer : framebuffer,
             width : width,
             height : height,
             mipmaps : mipmaps
           };
};
function resizeTarget(gl, target, width, height) {
    if (!(target.width === width && target.height === height)) {
        var textureTarget = gl['TEXTURE_2D'];
        var rgba = gl['RGBA'];
        var unsignedByte = gl['UNSIGNED_BYTE'];
        var renderbufferTarget = gl['RENDERBUFFER'];
        var depthComponent = gl['DEPTH_COMPONENT16'];
        gl.bindTexture(textureTarget, target.texture);
        gl.texImage2D(textureTarget, 0, rgba, width, height, 0, rgba, unsignedByte, null);
        if (target.depth) {
            gl.bindRenderbuffer(renderbufferTarget, target.depth);
            gl.renderbufferStorage(renderbufferTarget, depthComponent, width, height);
        };
        target.width = width;
        return target.height = height;
    };
};
function makeSceneTarget(gl, width, height, samples) {
    if (samples <= 1) {
        var resolve = makeTarget(gl, width, height, true, null);
        __PS_MV_REG = [];
        return { framebuffer : resolve.framebuffer,
                 color : null,
                 depth : null,
                 resolve : resolve,
                 samples : 1,
                 width : width,
                 height : height
               };
    } else {
        var resolve26 = makeTarget(gl, width, height, null, null);
        var framebuffer = gl.createFramebuffer();
        var color = gl.createRenderbuffer();
        var depth = gl.createRenderbuffer();
        var renderbufferTarget = gl['RENDERBUFFER'];
        var framebufferTarget = gl['FRAMEBUFFER'];
        var colorAttachment = gl['COLOR_ATTACHMENT0'];
        var depthAttachment = gl['DEPTH_ATTACHMENT'];
        var rgba8 = gl['RGBA8'];
        var depthComponent = gl['DEPTH_COMPONENT16'];
        var complete = gl['FRAMEBUFFER_COMPLETE'];
        gl.bindFramebuffer(framebufferTarget, framebuffer);
        gl.bindRenderbuffer(renderbufferTarget, color);
        gl.renderbufferStorageMultisample(renderbufferTarget, samples, rgba8, width, height);
        gl.framebufferRenderbuffer(framebufferTarget, colorAttachment, renderbufferTarget, color);
        gl.bindRenderbuffer(renderbufferTarget, depth);
        gl.renderbufferStorageMultisample(renderbufferTarget, samples, depthComponent, width, height);
        gl.framebufferRenderbuffer(framebufferTarget, depthAttachment, renderbufferTarget, depth);
        if (gl.checkFramebufferStatus(framebufferTarget) !== complete) {
            throw new Error('Multisample framebuffer is incomplete.');
        };
        gl.bindFramebuffer(framebufferTarget, null);
        __PS_MV_REG = [];
        return { framebuffer : framebuffer,
                 color : color,
                 depth : depth,
                 resolve : resolve26,
                 samples : samples,
                 width : width,
                 height : height
               };
    };
};
function resizeSceneTarget(gl, scene, width, height) {
    if (!(scene.width === width && scene.height === height)) {
        if (scene.samples <= 1) {
            resizeTarget(gl, scene.resolve, width, height);
        } else {
            var renderbufferTarget = gl['RENDERBUFFER'];
            var rgba8 = gl['RGBA8'];
            var depthComponent = gl['DEPTH_COMPONENT16'];
            var samples27 = scene.samples;
            gl.bindRenderbuffer(renderbufferTarget, scene.color);
            gl.renderbufferStorageMultisample(renderbufferTarget, samples27, rgba8, width, height);
            gl.bindRenderbuffer(renderbufferTarget, scene.depth);
            gl.renderbufferStorageMultisample(renderbufferTarget, samples27, depthComponent, width, height);
            resizeTarget(gl, scene.resolve, width, height);
        };
        scene.width = width;
        __PS_MV_REG = [];
        return scene.height = height;
    };
};
function bindTarget(gl, target) {
    gl.bindFramebuffer(gl['FRAMEBUFFER'], target.framebuffer);
    return gl.viewport(0, 0, target.width, target.height);
};
function bindSceneTarget(gl, scene) {
    gl.bindFramebuffer(gl['FRAMEBUFFER'], scene.framebuffer);
    return gl.viewport(0, 0, scene.width, scene.height);
};
function resolveSceneTarget(gl, scene) {
    var resolve28 = scene.resolve;
    if (scene.samples > 1) {
        gl.bindFramebuffer(gl['READ_FRAMEBUFFER'], scene.framebuffer);
        gl.bindFramebuffer(gl['DRAW_FRAMEBUFFER'], resolve28.framebuffer);
        gl.blitFramebuffer(0, 0, scene.width, scene.height, 0, 0, resolve28.width, resolve28.height, gl['COLOR_BUFFER_BIT'], gl['NEAREST']);
    };
    return resolve28;
};
function generateMipmaps(gl, target) {
    var textureTarget = gl['TEXTURE_2D'];
    gl.bindTexture(textureTarget, target.texture);
    return gl.generateMipmap(textureTarget);
};
function bindScreen(gl, canvas) {
    gl.bindFramebuffer(gl['FRAMEBUFFER'], null);
    return gl.viewport(0, 0, canvas.width, canvas.height);
};

function uniformTable(gl, program) {
    var count = gl.getProgramParameter(program, gl['ACTIVE_UNIFORMS']);
    var names = [];
    var types = [];
    for (var index = 0; index < count; index += 1) {
        var info = gl.getActiveUniform(program, index);
        var name29 = info.name;
        if (name29.indexOf('[') < 0) {
            names.push(name29);
            types.push(info.type);
        };
    };
    return { names : names, types : types };
};
function uniformType(table, name) {
    var index = table.names.indexOf(name);
    return index >= 0 ? table.types[index] : null;
};
function uniformValue(gl, type, value) {
    if (type === gl['FLOAT']) {
        return value;
    } else if (type === gl['FLOAT_VEC2']) {
        __PS_MV_REG = [];
        return new Float32Array(value);
    } else if (type === gl['FLOAT_VEC3']) {
        __PS_MV_REG = [];
        return new Float32Array(value);
    } else if (type === gl['FLOAT_VEC4']) {
        __PS_MV_REG = [];
        return new Float32Array(value);
    } else {
        __PS_MV_REG = [];
        return value;
    };
};
function describeUniform(gl, program, table, name, value) {
    var type = uniformType(table, name);
    var location = gl.getUniformLocation(program, name);
    __PS_MV_REG = [];
    return type && location ? { location : location,
                            type : type,
                            value : uniformValue(gl, type, value)
                          } : null;
};
function setUniform(gl, uniform) {
    var location29 = uniform.location;
    var type30 = uniform.type;
    var value31 = uniform.value;
    if (type30 === gl['FLOAT']) {
        return gl.uniform1f(location29, value31);
    } else if (type30 === gl['FLOAT_VEC2']) {
        return gl.uniform2fv(location29, value31);
    } else if (type30 === gl['FLOAT_VEC3']) {
        return gl.uniform3fv(location29, value31);
    } else if (type30 === gl['FLOAT_VEC4']) {
        return gl.uniform4fv(location29, value31);
    } else if (type30 === gl['INT']) {
        return gl.uniform1i(location29, value31);
    } else if (type30 === gl['BOOL']) {
        return gl.uniform1i(location29, value31);
    } else if (type30 === gl['SAMPLER_2D']) {
        return gl.uniform1i(location29, value31);
    };
};
function makePass(gl, descriptor) {
    var program = makeProgram(gl, POSTVERTEXSOURCE, descriptor.fragment);
    var table = uniformTable(gl, program);
    var values = descriptor.uniforms;
    var names = Object.keys(values);
    var uniforms = [];
    for (var index = 0; index < names.length; index += 1) {
        var uniform = describeUniform(gl, program, table, names[index], values[names[index]]);
        if (uniform) {
            uniforms.push(uniform);
        };
    };
    __PS_MV_REG = [];
    return { program : program,
             stage : descriptor.stage,
             mipmaps : descriptor.mipmaps,
             uniforms : uniforms,
             sampler : gl.getUniformLocation(program, 'uScene'),
             time : gl.getUniformLocation(program, 'uTime'),
             resolution : gl.getUniformLocation(program, 'uResolution'),
             inputResolution : gl.getUniformLocation(program, 'uInputResolution'),
             pitch : gl.getUniformLocation(program, 'uPitch'),
             progress : gl.getUniformLocation(program, 'uProgress'),
             velocity : gl.getUniformLocation(program, 'uVelocity')
           };
};
function compilePipeline(gl, settings, descriptors) {
    var passes = [];
    var keys = [];
    var buckets = [];
    for (var index = 0; index < descriptors.length; index += 1) {
        var pass = makePass(gl, descriptors[index]);
        var key = stageKey(pass.stage, pass.mipmaps);
        passes.push(pass);
        if (keys.indexOf(key) < 0) {
            keys.push(key);
            buckets.push([]);
        };
    };
    __PS_MV_REG = [];
    return { passes : passes,
             keys : keys,
             buckets : buckets,
             cellCount : settings.post.cellCount
           };
};
function bucketOf(pipeline, key) {
    var index = pipeline.keys.indexOf(key);
    return index >= 0 ? pipeline.buckets[index] : null;
};
function acquireTarget(gl, pipeline, stage, mipmaps, width, height) {
    var bucket = bucketOf(pipeline, stageKey(stage, mipmaps));
    var target = bucket.pop();
    if (target) {
        resizeTarget(gl, target, width, height);
        __PS_MV_REG = [];
        return target;
    } else {
        __PS_MV_REG = [];
        return makeTarget(gl, width, height, null, mipmaps);
    };
};
function releaseTarget(pipeline, stage, mipmaps, target) {
    __PS_MV_REG = [];
    return bucketOf(pipeline, stageKey(stage, mipmaps)).push(target);
};
function applyUniforms(gl, pass, frame, width, height, input, pitch) {
    if (pass.time) {
        gl.uniform1f(pass.time, frame.time);
    };
    if (pass.progress) {
        gl.uniform1f(pass.progress, frame.progress);
    };
    if (pass.velocity) {
        gl.uniform1f(pass.velocity, frame.velocity);
    };
    if (pass.pitch) {
        gl.uniform1f(pass.pitch, pitch);
    };
    if (pass.resolution) {
        gl.uniform2f(pass.resolution, width, height);
    };
    if (pass.inputResolution) {
        gl.uniform2f(pass.inputResolution, input.width, input.height);
    };
    for (var index = 0; index < pass.uniforms.length; index += 1) {
        setUniform(gl, pass.uniforms[index]);
    };
};
function drawPass(gl, pass, quad, input) {
    gl.disable(gl['DEPTH_TEST']);
    gl.disable(gl['CULL_FACE']);
    gl.disable(gl['BLEND']);
    gl.activeTexture(gl['TEXTURE0']);
    gl.bindTexture(gl['TEXTURE_2D'], input.texture);
    if (pass.sampler) {
        gl.uniform1i(pass.sampler, 0);
    };
    bindAttribute(gl, pass.program, quad.position, 'aPosition', 2);
    __PS_MV_REG = [];
    return gl.drawArrays(gl['TRIANGLES'], 0, 3);
};
function runPipeline(gl, pipeline, quad, source, canvas, frame) {
    var passes32 = pipeline.passes;
    var pitch = pitchFor(frame.width, pipeline.cellCount);
    var input = source;
    var previous = null;
    for (var index = 0; index < passes32.length; index += 1) {
        var pass = passes32[index];
        if (index === passes32.length - 1) {
            gl.useProgram(pass.program);
            bindScreen(gl, canvas);
            applyUniforms(gl, pass, frame, canvas.width, canvas.height, input, pitch);
            drawPass(gl, pass, quad, input);
        } else {
            var size = stageSize(pass.stage, frame.width, frame.height, pitch);
            var target = acquireTarget(gl, pipeline, pass.stage, pass.mipmaps, size.width, size.height);
            gl.useProgram(pass.program);
            bindTarget(gl, target);
            applyUniforms(gl, pass, frame, size.width, size.height, input, pitch);
            drawPass(gl, pass, quad, input);
            if (pass.mipmaps) {
                generateMipmaps(gl, target);
            };
            input = target;
        };
        if (previous) {
            releaseTarget(pipeline, previous.stage, previous.mipmaps, previous.target);
        };
        if (index !== passes32.length - 1) {
            previous = { stage : pass.stage,
                      mipmaps : pass.mipmaps,
                      target : input
                    };
        };
    };
    __PS_MV_REG = [];
    return null;
};

function scrollLength(element) {
    var total = element ? element.offsetHeight : document.documentElement.scrollHeight;
    __PS_MV_REG = [];
    return Math.max(0, total - window.innerHeight);
};
function scrollProgressAt(length) {
    __PS_MV_REG = [];
    return length > 0 ? clamp(window.scrollY / length, 0, 1) : 0;
};
function scrollProgress(elementId) {
    __PS_MV_REG = [];
    return scrollProgressAt(scrollLength(document.getElementById(elementId)));
};
function makeScrollReader(elementId) {
    var element = document.getElementById(elementId);
    var length = 0;
    var measure = function () {
        __PS_MV_REG = [];
        return length = scrollLength(element);
    };
    var read = function () {
        __PS_MV_REG = [];
        return scrollProgressAt(length);
    };
    measure();
    __PS_MV_REG = [];
    return { read : read,
             measure : measure,
             element : element
           };
};
function canvasSize(canvas) {
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    var width = Math.max(1, Math.floor(canvas.clientWidth * ratio));
    var height = Math.max(1, Math.floor(canvas.clientHeight * ratio));
    __PS_MV_REG = [];
    return { width : width, height : height };
};
function makeCanvasSizeReader(canvas) {
    var size = canvasSize(canvas);
    var measure = function () {
        var next = canvasSize(canvas);
        size.width = next.width;
        __PS_MV_REG = [];
        return size.height = next.height;
    };
    var read = function () {
        return size;
    };
    __PS_MV_REG = [];
    return { read : read, measure : measure };
};
function makeWorld(settings) {
    var scene33 = settings.scene;
    __PS_MV_REG = [];
    return { scene : scene33,
             geometry : buildGeometry(),
             cells : buildCells(scene33.divisions, scene33.shatter)
           };
};
function createRenderer(gl, canvas, world, settings, samples) {
    __PS_MV_REG = [];
    return { gl : gl,
             canvas : canvas,
             mesh : makeMesh(gl, world.geometry),
             quad : makeQuad(gl),
             sceneProgram : makeSceneProgram(gl, settings),
             pipeline : compilePipeline(gl, settings, halftonePasses(settings)),
             sceneTarget : makeSceneTarget(gl, 1, 1, samples)
           };
};
function resizeRenderer(renderer, size) {
    var gl34 = renderer.gl;
    var canvas35 = renderer.canvas;
    if (canvas35.width !== size.width) {
        canvas35.width = size.width;
    };
    if (canvas35.height !== size.height) {
        canvas35.height = size.height;
    };
    __PS_MV_REG = [];
    return resizeSceneTarget(gl34, renderer.sceneTarget, size.width, size.height);
};
function drawScene(renderer, frame) {
    var gl36 = renderer.gl;
    var sceneProgram37 = renderer.sceneProgram;
    var models38 = frame.models;
    bindSceneTarget(gl36, renderer.sceneTarget);
    gl36.enable(gl36['DEPTH_TEST']);
    gl36.enable(gl36['CULL_FACE']);
    gl36.disable(gl36['BLEND']);
    gl36.clear(gl36['COLOR_BUFFER_BIT'] + gl36['DEPTH_BUFFER_BIT']);
    gl36.useProgram(sceneProgram37.program);
    gl36.uniformMatrix4fv(sceneProgram37.viewProjection, false, frame.viewProjection);
    bindMesh(gl36, sceneProgram37.program, renderer.mesh);
    for (var index = 0; index < models38.length; index += 1) {
        gl36.uniformMatrix4fv(sceneProgram37.model, false, models38[index]);
        gl36.drawElements(gl36['TRIANGLES'], renderer.mesh.count, gl36['UNSIGNED_SHORT'], 0);
    };
};
function renderFrame(renderer, frame) {
    var gl39 = renderer.gl;
    drawScene(renderer, frame);
    __PS_MV_REG = [];
    return runPipeline(gl39, renderer.pipeline, renderer.quad, resolveSceneTarget(gl39, renderer.sceneTarget), renderer.canvas, frame);
};
function makeMotionQuery() {
    return window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
};
function makeSession(canvas, gl, samples, settings, progressSource, sizeSource) {
    var now40 = performance.now();
    var motionQuery = makeMotionQuery();
    var reducedMotion = motionQuery && motionQuery.matches ? true : false;
    __PS_MV_REG = [];
    return { canvas : canvas,
             gl : gl,
             samples : samples,
             settings : settings,
             progressSource : progressSource,
             sizeSource : sizeSource,
             world : makeWorld(settings),
             renderer : null,
             started : now40,
             progress : progressSource.read(),
             velocity : 0,
             last : now40,
             animation : null,
             resizeObserver : null,
             motionQuery : motionQuery,
             reducedMotion : reducedMotion,
             running : true
           };
};
function stopLoop(session) {
    if (session.animation) {
        window.cancelAnimationFrame(session.animation);
        return session.animation = null;
    };
};
function renderStaticFrame(session) {
    var renderer41 = session.renderer;
    if (renderer41) {
        var sizeSource42 = session.sizeSource;
        var size = sizeSource42.read();
        var canvas43 = session.canvas;
        resizeRenderer(renderer41, size);
        var progressSource44 = session.progressSource;
        var progress = progressSource44.read();
        var width45 = canvas43.width;
        var height46 = canvas43.height;
        var description = sceneDescription(0, progress, width45, height46, session.world);
        session.progress = progress;
        session.velocity = 0;
        __PS_MV_REG = [];
        return renderFrame(renderer41, { width : width45,
                                         height : height46,
                                         time : 0,
                                         progress : progress,
                                         velocity : 0,
                                         viewProjection : description.viewProjection,
                                         models : description.models
                                       });
    };
};
function showStaticFrame(session) {
    if (session.running && session.reducedMotion) {
        stopLoop(session);
        var done = null;
        var frame = function () {
            session.animation = null;
            if (session.running && session.reducedMotion && session.renderer) {
                renderStaticFrame(session);
            };
            __PS_MV_REG = [];
            return done = true;
        };
        var animation = requestAnimationFrame(frame);
        __PS_MV_REG = [];
        return !done ? (session.animation = animation) : null;
    };
};
function startLoop(session) {
    var frame = function (now) {
        if (session.running) {
            session.animation = null;
            resizeRenderer(session.renderer, session.sizeSource.read());
            var canvas47 = session.canvas;
            var dt = Math.max(0, Math.min(0.1, (now - session.last) / 1000));
            var rate = 1 - Math.exp(-6 * dt);
            var seconds = (now - session.started) / 1000;
            var target = session.progressSource.read();
            var instant = (target - session.progress) / Math.max(dt, 0.0001);
            session.last = now;
            session.progress += (target - session.progress) * rate;
            session.velocity += (instant - session.velocity) * rate;
            var width48 = canvas47.width;
            var height49 = canvas47.height;
            var description = sceneDescription(seconds, session.progress, width48, height49, session.world);
            renderFrame(session.renderer, { width : width48,
                                            height : height49,
                                            time : seconds,
                                            progress : session.progress,
                                            velocity : session.velocity,
                                            viewProjection : description.viewProjection,
                                            models : description.models
                                          });
            __PS_MV_REG = [];
            return session.animation = requestAnimationFrame(frame);
        };
    };
    __PS_MV_REG = [];
    return session.animation = requestAnimationFrame(frame);
};
function measureSession(session) {
    var progressSource50 = session.progressSource;
    var sizeSource51 = session.sizeSource;
    if (progressSource50.measure) {
        progressSource50.measure();
    };
    sizeSource51.measure();
    if (session.renderer) {
        resizeRenderer(session.renderer, sizeSource51.read());
    };
    __PS_MV_REG = [];
    return session.running && session.reducedMotion ? renderStaticFrame(session) : null;
};
function watchResize(session) {
    var measure = function () {
        __PS_MV_REG = [];
        return measureSession(session);
    };
    var canvas52 = session.canvas;
    var element53 = session.progressSource.element;
    var resizeObserver = window['ResizeObserver'];
    window.addEventListener('resize', measure);
    if (resizeObserver) {
        var observer = new resizeObserver(measure);
        session.resizeObserver = observer;
        observer.observe(canvas52);
        __PS_MV_REG = [];
        return element53 ? observer.observe(element53) : observer.observe(document.documentElement);
    };
};
function watchMotion(session) {
    var query = session.motionQuery;
    if (query && query.addEventListener) {
        return query.addEventListener('change', function () {
            session.reducedMotion = query.matches ? true : false;
            if (session.reducedMotion) {
                stopLoop(session);
                __PS_MV_REG = [];
                return session.running ? showStaticFrame(session) : null;
            } else {
                if (session.running) {
                    stopLoop(session);
                    __PS_MV_REG = [];
                    return startLoop(session);
                };
            };
        });
    };
};
function pauseSession(session) {
    session.running = null;
    __PS_MV_REG = [];
    return stopLoop(session);
};
function resumeSession(session) {
    if (!session.running) {
        session.renderer = createRenderer(session.gl, session.canvas, session.world, session.settings, session.samples);
        var now54 = performance.now();
        session.started = now54;
        session.last = now54;
        session.running = true;
        __PS_MV_REG = [];
        return session.reducedMotion ? showStaticFrame(session) : startLoop(session);
    };
};
function showFallback() {
    var fallback = document.getElementById('scene-fallback');
    return fallback ? (fallback.hidden = false) : null;
};
function start() {
    var _js56 = arguments.length;
    for (var n55 = 0; n55 < _js56; n55 += 2) {
        switch (arguments[n55]) {
        case 'canvas-id':
            canvasId = arguments[n55 + 1];
            break;
        case 'progress-element':
            progressElement = arguments[n55 + 1];
            break;
        case 'settings':
            settings = arguments[n55 + 1];
            break;
        case 'read-progress':
            readProgress = arguments[n55 + 1];
        };
    };
    var canvasId = 'undefined' === typeof canvasId ? 'scene' : canvasId;
    var progressElement = 'undefined' === typeof progressElement ? 'scene-spacer' : progressElement;
    var settings = 'undefined' === typeof settings ? makeSettings() : settings;
    var readProgress;
    var canvas = document.getElementById(canvasId);
    var attributes = { alpha : false, antialias : true };
    var gl = canvas && canvas.getContext('webgl2', attributes);
    if (gl == null) {
        showFallback();
        __PS_MV_REG = [];
        return null;
    } else {
        var samples = Math.max(1, Math.min(4, gl.getParameter(gl['MAX_SAMPLES'])));
        var sizeSource = makeCanvasSizeReader(canvas);
        var progressSource = readProgress ? { read : readProgress, measure : null } : makeScrollReader(progressElement);
        var session = makeSession(canvas, gl, samples, settings, progressSource, sizeSource);
        try {
            session.renderer = createRenderer(gl, canvas, session.world, settings, samples);
            gl.clearColor(0, 0, 0, 0);
            canvas.addEventListener('webglcontextlost', function (event) {
                event.preventDefault();
                __PS_MV_REG = [];
                return pauseSession(session);
            });
            canvas.addEventListener('webglcontextrestored', function (event) {
                __PS_MV_REG = [];
                return resumeSession(session);
            });
            watchResize(session);
            watchMotion(session);
            if (session.reducedMotion) {
                showStaticFrame(session);
            } else {
                startLoop(session);
            };
            __PS_MV_REG = [];
            return session;
        } catch (condition) {
            console.error(condition);
            showFallback();
            __PS_MV_REG = [];
            return null;
        };
    };
};

