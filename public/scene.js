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
function quaternionNormalize(q) {
    var length = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
    __PS_MV_REG = [];
    return length > 0 ? [q[0] / length, q[1] / length, q[2] / length, q[3] / length] : [0, 0, 0, 1];
};
function arcballVector(x, y) {
    var radiusSquared = x * x + y * y;
    if (radiusSquared <= 1) {
        __PS_MV_REG = [];
        return [x, y, Math.sqrt(1 - radiusSquared)];
    } else {
        var length = Math.sqrt(radiusSquared);
        __PS_MV_REG = [];
        return [x / length, y / length, 0];
    };
};
function arcballDelta(from, to) {
    var axis = cross(from, to);
    var dot = dotProduct(from, to);
    var w = 1 + dot;
    var length = Math.sqrt(axis[0] * axis[0] + axis[1] * axis[1] + axis[2] * axis[2] + w * w);
    if (length < 0.000000001) {
        if (dot > 0.000000001) {
            __PS_MV_REG = [];
            return [0, 0, 0, 1];
        } else {
            var candidate = cross(from, [0, 1, 0]);
            var fallback = cross(from, [1, 0, 0]);
            var perpendicular = dotProduct(candidate, candidate) > 0.000001 ? candidate : fallback;
            __PS_MV_REG = [];
            return quaternionNormalize([perpendicular[0], perpendicular[1], perpendicular[2], 0]);
        };
    } else {
        __PS_MV_REG = [];
        return [axis[0] / length, axis[1] / length, axis[2] / length, w / length];
    };
};
function quaternionDot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
};
function quaternionSlerp(a, b, amount) {
    var amount1 = clamp(amount, 0, 1);
    var dot = quaternionDot(a, b);
    var sign = dot < 0 ? -1 : 1;
    var dot2 = dot * sign;
    var bx = sign * b[0];
    var by = sign * b[1];
    var bz = sign * b[2];
    var bw = sign * b[3];
    if (dot2 > 0.9995) {
        __PS_MV_REG = [];
        return quaternionNormalize([(1 - amount1) * a[0] + amount1 * bx, (1 - amount1) * a[1] + amount1 * by, (1 - amount1) * a[2] + amount1 * bz, (1 - amount1) * a[3] + amount1 * bw]);
    } else {
        var theta = Math.acos(clamp(dot2, -1, 1));
        var sine = Math.sin(theta);
        var wa = Math.sin((1 - amount1) * theta) / sine;
        var wb = Math.sin(amount1 * theta) / sine;
        __PS_MV_REG = [];
        return quaternionNormalize([wa * a[0] + wb * bx, wa * a[1] + wb * by, wa * a[2] + wb * bz, wa * a[3] + wb * bw]);
    };
};
function quaternionAxisAngle(q) {
    var q3 = quaternionNormalize(q);
    var q4 = q3[3] < 0 ? [-q3[0], -q3[1], -q3[2], -q3[3]] : q3;
    var w = clamp(q4[3], -1, 1);
    var angle = 2 * Math.acos(w);
    var sine = Math.sqrt(Math.max(0, 1 - w * w));
    __PS_MV_REG = [];
    return sine < 0.000001 ? [0, 0, 0, angle] : [q4[0] / sine, q4[1] / sine, q4[2] / sine, angle];
};
function vectorLength(v) {
    __PS_MV_REG = [];
    return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
};
function angularVelocity(delta, dt, maxSpeed) {
    var axisAngle = quaternionAxisAngle(delta);
    var angle = axisAngle[3];
    if (angle <= 0.000000001) {
        __PS_MV_REG = [];
        return [0, 0, 0];
    } else {
        var speed = dt > 0.000001 ? angle / dt : 0;
        var clamped = Math.min(speed, maxSpeed);
        __PS_MV_REG = [];
        return [clamped * axisAngle[0], clamped * axisAngle[1], clamped * axisAngle[2]];
    };
};
function blendVelocity(previous, next, blend) {
    var keep = 1 - blend;
    return [keep * previous[0] + blend * next[0], keep * previous[1] + blend * next[1], keep * previous[2] + blend * next[2]];
};
function decayVelocity(velocity, dt, rate) {
    var factor = Math.exp(-(rate * dt));
    __PS_MV_REG = [];
    return [factor * velocity[0], factor * velocity[1], factor * velocity[2]];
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
                                    spin : 0.05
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
                                 ragged : 0,
                                 dust : 0,
                                 dropout : 0,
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
        var angle5 = stage.angle;
        var cosine = Math.abs(Math.cos(angle5));
        var sine = Math.abs(Math.sin(angle5));
        var halfWidth = Math.ceil((width * cosine + height * sine) / (2 * pitch));
        var halfHeight = Math.ceil((width * sine + height * cosine) / (2 * pitch));
        __PS_MV_REG = [];
        return { width : 2 * halfWidth, height : 2 * halfHeight };
    } else {
        var ratio6 = stage.ratio;
        __PS_MV_REG = [];
        return { width : Math.max(1, Math.floor(width * ratio6 + 0.5)), height : Math.max(1, Math.floor(height * ratio6 + 0.5)) };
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
    var jitter7 = shatter.jitter;
    var spin8 = shatter.spin;
    var spinRange9 = shatter.spinRange;
    var twistRange10 = shatter.twistRange;
    var cells = [];
    for (var x = 0; x < divisions; x += 1) {
        for (var y = 0; y < divisions; y += 1) {
            for (var z = 0; z < divisions; z += 1) {
                var index = cells.length;
                var center = [-1 + cellSize * (x + 0.5), -1 + cellSize * (y + 0.5), -1 + cellSize * (z + 0.5)];
                var phase = hashRandom(index * 13 + 3);
                var direction = normalize([center[0] * 2.0 + (hashRandom(index * 7 + 1) - 0.5) * jitter7, center[1] * 2.0 + (hashRandom(index * 7 + 2) - 0.5) * jitter7, center[2] * 2.0 + (hashRandom(index * 7 + 3) - 0.5) * jitter7]);
                cells.push({ center : center,
                             direction : direction,
                             phase : phase,
                             spin : spin8 + hashRandom(index * 5 + 1) * spinRange9,
                             twist : (hashRandom(index * 5 + 2) - 0.5) * twistRange10
                           });
            };
        };
    };
    __PS_MV_REG = [];
    return cells;
};
function rotationQuaternion(seconds, rotation) {
    var base = quaternionMultiply(quaternionMultiply(axisAngleQuaternion([0, 1, 0], rotation.baseYaw), axisAngleQuaternion([1, 0, 0], rotation.baseTilt)), axisAngleQuaternion([0, 0, 1], rotation.baseRoll));
    var spin11 = axisAngleQuaternion([0, 1, 0], seconds * rotation.spin);
    __PS_MV_REG = [];
    return quaternionMultiply(spin11, base);
};
function autoRotation(seconds, rotation) {
    __PS_MV_REG = [];
    return quaternionMatrix(rotationQuaternion(seconds, rotation));
};
function cellDepth(center, divisions) {
    var extent = Math.max(Math.abs(center[0]), Math.abs(center[1]), Math.abs(center[2]));
    var reach = 1 - 1 / divisions;
    __PS_MV_REG = [];
    return clamp(1 - extent / reach, 0, 1);
};
function cellOnsetBlend(cell, divisions, erosion) {
    var center12 = cell.center;
    var jitter13 = erosion.jitter;
    var depth = cellDepth(center12, divisions);
    var grain = valueNoise(center12[0] * 1.7 + 3.1, center12[1] * 1.7 + 5.7, center12[2] * 1.7 + 1.3);
    var phase14 = cell.phase;
    __PS_MV_REG = [];
    return (1 - jitter13) * depth + jitter13 * (0.75 * grain + 0.25 * phase14);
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
    var morph15 = scene.morph;
    var erosion16 = scene.erosion;
    var lines = smoothStep(morph15.linesStart, morph15.linesEnd, progress);
    var spread = smoothStep(morph15.spreadStart, morph15.spreadEnd, progress);
    var erode = smoothStep(erosion16.start, erosion16.end, progress);
    __PS_MV_REG = [];
    return { lines : lines,
             spread : spread,
             scale : (1 / scene.divisions) * (1 - morph15.shrink * lines),
             pushFactor : morph15.push * spread,
             drift : morph15.drift * spread * spread,
             erode : erode,
             erosion : erosion16,
             divisions : scene.divisions,
             onsetScale : onsetScale
           };
};
function cellModel(cell, group, parameters) {
    var amount = parameters.spread;
    var erosion17 = parameters.erosion;
    var pushFactor18 = parameters.pushFactor;
    var drift19 = parameters.drift;
    var onset = cellOnset(cell, parameters.divisions, erosion17, parameters.onsetScale);
    var decay = cellDecay(onset, parameters.erode, erosion17.duration);
    var release = smoothStep(0, 1, decay);
    var center20 = cell.center;
    var direction21 = cell.direction;
    var push = drift19 + erosion17.release * release;
    var position = translation(center20[0] * (1 + pushFactor18) + direction21[0] * push, center20[1] * (1 + pushFactor18) + direction21[1] * push, center20[2] * (1 + pushFactor18) + direction21[2] * push);
    var spin22 = multiply(rotationY(cell.twist * amount), rotationX(cell.spin * amount + erosion17.spin * release));
    var scale23 = parameters.scale * (1 - erosion17.shrink * release);
    __PS_MV_REG = [];
    return multiply(group, multiply(position, multiply(spin22, scaling(scale23))));
};
function cellModels(cells, group, parameters) {
    var models = [];
    for (var index = 0; index < cells.length; index += 1) {
        models.push(cellModel(cells[index], group, parameters));
    };
    __PS_MV_REG = [];
    return models;
};
function sceneDescription(seconds, progress, width, height, world, drag) {
    var scene24 = world.scene;
    var parameters = sceneParameters(progress, scene24, world.onsetScale);
    var spread25 = parameters.spread;
    var aspect = width / height;
    var baseDistance26 = aspect < 1 ? scene24.baseDistance / aspect : scene24.baseDistance;
    var distance = baseDistance26 * (1 + scene24.cameraSpread * spread25);
    var projection = perspective(scene24.fov, aspect, 0.1, 100);
    var view = lookAt([0, 0, distance], [0, 0, 0], [0, 1, 0]);
    var group = quaternionMatrix(quaternionMultiply(drag ? drag : [0, 0, 0, 1], rotationQuaternion(seconds, scene24.rotation)));
    var solid = progress < scene24.solidBelow;
    var models = solid ? [group] : cellModels(world.cells, group, parameters);
    __PS_MV_REG = [];
    return { viewProjection : multiply(projection, view), models : models };
};

function halftonePasses(settings) {
    var post27 = settings.post;
    var erosion28 = settings.scene.erosion;
    var angle = post27.gridAngle * (3.1415927 / 180);
    __PS_MV_REG = [];
    return [{ fragment : TONEFRAGMENTSOURCE,
              stage : ratioStage(1),
              mipmaps : null,
              uniforms : { 'uDirection' : [1, 0],
                           'uLevels' : 1,
                           'uBlurRadius' : post27.blurRadius,
                           'uBlack' : post27.black,
                           'uWhite' : post27.white
                         }
            }, { fragment : TONEFRAGMENTSOURCE,
                 stage : ratioStage(1),
                 mipmaps : null,
                 uniforms : { 'uDirection' : [0, 1],
                              'uLevels' : 0,
                              'uBlurRadius' : post27.blurRadius
                            }
               }, { fragment : CELLFRAGMENTSOURCE,
                    stage : gridStage(angle),
                    mipmaps : null,
                    uniforms : { 'uGridAngle' : post27.gridAngle,
                                 'uPopRange' : [erosion28.start, erosion28.end],
                                 'uPopJitter' : post27.popJitter,
                                 'uPopReach' : post27.popReach,
                                 'uPopSteps' : post27.popSteps,
                                 'uPopGroup' : post27.popGroup,
                                 'uPopBlob' : post27.popBlob,
                                 'uPopNoiseScale' : post27.popNoiseScale
                               }
                  }, { fragment : HALFTONEFRAGMENTSOURCE,
                       stage : ratioStage(1),
                       mipmaps : null,
                       uniforms : { 'uGridAngle' : post27.gridAngle,
                                    'uPaper' : post27.paper,
                                    'uInk' : post27.ink
                                  }
                     }, { fragment : GRAINFRAGMENTSOURCE,
                          stage : ratioStage(1),
                          mipmaps : null,
                          uniforms : { 'uRagged' : post27.ragged,
                                       'uDust' : post27.dust,
                                       'uDropout' : post27.dropout,
                                       'uPaper' : post27.paper,
                                       'uInk' : post27.ink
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
    var indices29 = geometry.indices;
    __PS_MV_REG = [];
    return { position : makeBuffer(gl, arrayBuffer, new Float32Array(geometry.positions)),
             normal : makeBuffer(gl, arrayBuffer, new Float32Array(geometry.normals)),
             color : makeBuffer(gl, arrayBuffer, new Float32Array(geometry.colors)),
             index : makeBuffer(gl, elementArrayBuffer, new Uint16Array(indices29)),
             count : indices29.length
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
    var scene30 = settings.scene;
    var program = makeProgram(gl, SCENEVERTEXSOURCE, SCENEFRAGMENTSOURCE);
    gl.useProgram(program);
    gl.uniform3fv(gl.getUniformLocation(program, 'uLightDirection'), new Float32Array(scene30.light));
    gl.uniform1f(gl.getUniformLocation(program, 'uAmbient'), scene30.ambient);
    gl.uniform1f(gl.getUniformLocation(program, 'uDiffuse'), scene30.diffuse);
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
        var resolve31 = makeTarget(gl, width, height, null, null);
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
                 resolve : resolve31,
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
            var samples32 = scene.samples;
            gl.bindRenderbuffer(renderbufferTarget, scene.color);
            gl.renderbufferStorageMultisample(renderbufferTarget, samples32, rgba8, width, height);
            gl.bindRenderbuffer(renderbufferTarget, scene.depth);
            gl.renderbufferStorageMultisample(renderbufferTarget, samples32, depthComponent, width, height);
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
    var resolve33 = scene.resolve;
    if (scene.samples > 1) {
        gl.bindFramebuffer(gl['READ_FRAMEBUFFER'], scene.framebuffer);
        gl.bindFramebuffer(gl['DRAW_FRAMEBUFFER'], resolve33.framebuffer);
        gl.blitFramebuffer(0, 0, scene.width, scene.height, 0, 0, resolve33.width, resolve33.height, gl['COLOR_BUFFER_BIT'], gl['NEAREST']);
    };
    return resolve33;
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
        var name34 = info.name;
        if (name34.indexOf('[') < 0) {
            names.push(name34);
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
    var location34 = uniform.location;
    var type35 = uniform.type;
    var value36 = uniform.value;
    if (type35 === gl['FLOAT']) {
        return gl.uniform1f(location34, value36);
    } else if (type35 === gl['FLOAT_VEC2']) {
        return gl.uniform2fv(location34, value36);
    } else if (type35 === gl['FLOAT_VEC3']) {
        return gl.uniform3fv(location34, value36);
    } else if (type35 === gl['FLOAT_VEC4']) {
        return gl.uniform4fv(location34, value36);
    } else if (type35 === gl['INT']) {
        return gl.uniform1i(location34, value36);
    } else if (type35 === gl['BOOL']) {
        return gl.uniform1i(location34, value36);
    } else if (type35 === gl['SAMPLER_2D']) {
        return gl.uniform1i(location34, value36);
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
    var passes37 = pipeline.passes;
    var pitch = pitchFor(frame.width, pipeline.cellCount);
    var input = source;
    var previous = null;
    for (var index = 0; index < passes37.length; index += 1) {
        var pass = passes37[index];
        if (index === passes37.length - 1) {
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
        if (index !== passes37.length - 1) {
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
    var scene38 = settings.scene;
    var cells = buildCells(scene38.divisions, scene38.shatter);
    __PS_MV_REG = [];
    return { scene : scene38,
             geometry : buildGeometry(),
             cells : cells,
             onsetScale : cellOnsetScale(cells, scene38.divisions, scene38.erosion)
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
    var gl39 = renderer.gl;
    var canvas40 = renderer.canvas;
    if (canvas40.width !== size.width) {
        canvas40.width = size.width;
    };
    if (canvas40.height !== size.height) {
        canvas40.height = size.height;
    };
    __PS_MV_REG = [];
    return resizeSceneTarget(gl39, renderer.sceneTarget, size.width, size.height);
};
function drawScene(renderer, frame) {
    var gl41 = renderer.gl;
    var sceneProgram42 = renderer.sceneProgram;
    var models43 = frame.models;
    bindSceneTarget(gl41, renderer.sceneTarget);
    gl41.enable(gl41['DEPTH_TEST']);
    gl41.enable(gl41['CULL_FACE']);
    gl41.disable(gl41['BLEND']);
    gl41.clear(gl41['COLOR_BUFFER_BIT'] + gl41['DEPTH_BUFFER_BIT']);
    gl41.useProgram(sceneProgram42.program);
    gl41.uniformMatrix4fv(sceneProgram42.viewProjection, false, frame.viewProjection);
    bindMesh(gl41, sceneProgram42.program, renderer.mesh);
    for (var index = 0; index < models43.length; index += 1) {
        gl41.uniformMatrix4fv(sceneProgram42.model, false, models43[index]);
        gl41.drawElements(gl41['TRIANGLES'], renderer.mesh.count, gl41['UNSIGNED_SHORT'], 0);
    };
};
function renderFrame(renderer, frame) {
    var gl44 = renderer.gl;
    drawScene(renderer, frame);
    __PS_MV_REG = [];
    return runPipeline(gl44, renderer.pipeline, renderer.quad, resolveSceneTarget(gl44, renderer.sceneTarget), renderer.canvas, frame);
};
var DRAGSLERPRATE = 15;
var DRAGDECAYRATE = 5;
var DRAGMAXSPEED = 8;
var DRAGCOASTTHRESHOLD = 0.12;
var DRAGIDLESECONDS = 0.12;
function makeMotionQuery() {
    return window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
};
function makeSession(canvas, gl, samples, settings, progressSource, sizeSource) {
    var now45 = performance.now();
    var motionQuery = makeMotionQuery();
    var reducedMotion = motionQuery && motionQuery.matches ? true : false;
    var dragHint = document.getElementById('drag-hint');
    __PS_MV_REG = [];
    return { canvas : canvas,
             gl : gl,
             samples : samples,
             settings : settings,
             progressSource : progressSource,
             sizeSource : sizeSource,
             world : makeWorld(settings),
             renderer : null,
             progress : progressSource.read(),
             velocity : 0,
             last : now45,
             spinSeconds : 0,
             dragRotation : [0, 0, 0, 1],
             dragTarget : [0, 0, 0, 1],
             dragVelocity : [0, 0, 0],
             coasting : false,
             dragging : false,
             dragPointerId : null,
             dragPointerType : null,
             dragOrigin : null,
             dragVector : null,
             dragLastTime : now45,
             animation : null,
             resizeObserver : null,
             visibilityObserver : null,
             motionQuery : motionQuery,
             reducedMotion : reducedMotion,
             dragHint : dragHint,
             visible : true,
             running : true
           };
};
function stopLoop(session) {
    if (session.animation) {
        window.cancelAnimationFrame(session.animation);
        return session.animation = null;
    };
};
function dragProgress(session) {
    return session.progressSource.read();
};
function dragEnabledP(session) {
    __PS_MV_REG = [];
    return dragProgress(session) < session.settings.scene.morph.spreadStart;
};
function pointerVector(canvas, event) {
    var rect = canvas.getBoundingClientRect();
    var width46 = rect.width > 0 ? rect.width : 1;
    var height47 = rect.height > 0 ? rect.height : 1;
    var x = ((event.clientX - rect.left) / width46) * 2 - 1;
    var y = 1 - ((event.clientY - rect.top) / height47) * 2;
    __PS_MV_REG = [];
    return arcballVector(x, y);
};
function stopCoast(session) {
    session.coasting = false;
    return session.dragVelocity = [0, 0, 0];
};
function endDrag(session) {
    var canvas48 = session.canvas;
    var pointerId = session.dragPointerId;
    if (canvas48 && pointerId != null && canvas48.releasePointerCapture) {
        if (canvas48.hasPointerCapture && canvas48.hasPointerCapture(pointerId)) {
            try {
                canvas48.releasePointerCapture(pointerId);
            } catch (condition) {
            };
        };
    };
    session.dragging = false;
    session.dragPointerId = null;
    session.dragPointerType = null;
    session.dragOrigin = null;
    session.dragVector = null;
    return canvas48 && canvas48.classList ? canvas48.classList.remove('is-dragging') : null;
};
function setDragHintHidden(session, hidden) {
    var hint = session.dragHint;
    return hint ? (hint.hidden = hidden) : null;
};
function beginPointer(session, event) {
    var canvas49 = session.canvas;
    if ((event.pointerType !== 'mouse' || event.button === 0) && session.dragPointerId == null && dragEnabledP(session)) {
        session.dragPointerId = event.pointerId;
        session.dragPointerType = event.pointerType;
        session.dragOrigin = [event.clientX, event.clientY];
        session.dragVector = pointerVector(canvas49, event);
        stopCoast(session);
        __PS_MV_REG = [];
        return session.dragging = false;
    };
};
function movePointer(session, event) {
    var canvas50 = session.canvas;
    if (session.dragPointerId != null && event.pointerId === session.dragPointerId) {
        if (!dragEnabledP(session)) {
            endDrag(session);
            __PS_MV_REG = [];
            return stopCoast(session);
        } else {
            var origin = session.dragOrigin;
            var dx = event.clientX - origin[0];
            var dy = event.clientY - origin[1];
            var distance = Math.hypot(dx, dy);
            var mouse = session.dragPointerType === 'mouse';
            if (session.dragging || (mouse ? distance >= 2 : Math.abs(dx) > Math.abs(dy) && distance >= 8)) {
                var next = pointerVector(canvas50, event);
                var now51 = performance.now();
                if (!session.dragging) {
                    session.dragging = true;
                    session.dragVector = next;
                    stopCoast(session);
                    session.dragLastTime = now51;
                    setDragHintHidden(session, true);
                    if (canvas50.classList) {
                        canvas50.classList.add('is-dragging');
                    };
                    if (canvas50.setPointerCapture) {
                        try {
                            canvas50.setPointerCapture(event.pointerId);
                        } catch (condition) {
                        };
                    };
                } else {
                    var previous = session.dragVector;
                    var delta = arcballDelta(previous, next);
                    var dt = Math.max(0.001, (now51 - session.dragLastTime) / 1000);
                    session.dragTarget = quaternionNormalize(quaternionMultiply(delta, session.dragTarget));
                    session.dragVector = next;
                    session.dragLastTime = now51;
                    if (session.reducedMotion) {
                        session.dragRotation = session.dragTarget;
                        stopCoast(session);
                    } else {
                        var sample = angularVelocity(delta, dt, DRAGMAXSPEED);
                        session.dragVelocity = blendVelocity(session.dragVelocity, sample, 0.5);
                    };
                };
                if (session.reducedMotion && session.renderer) {
                    renderStaticFrame(session);
                };
                __PS_MV_REG = [];
                return event.preventDefault();
            };
        };
    };
};
function releasePointer(session, event) {
    if (session.dragPointerId != null && event.pointerId === session.dragPointerId) {
        if (session.reducedMotion) {
            endDrag(session);
            __PS_MV_REG = [];
            return stopCoast(session);
        } else {
            var speed = vectorLength(session.dragVelocity);
            endDrag(session);
            __PS_MV_REG = [];
            return speed >= DRAGCOASTTHRESHOLD ? (session.coasting = true) : stopCoast(session);
        };
    };
};
function watchDrag(session) {
    var canvas52 = session.canvas;
    canvas52.addEventListener('pointerdown', function (event) {
        __PS_MV_REG = [];
        return beginPointer(session, event);
    });
    canvas52.addEventListener('pointermove', function (event) {
        __PS_MV_REG = [];
        return movePointer(session, event);
    });
    canvas52.addEventListener('pointerup', function (event) {
        __PS_MV_REG = [];
        return releasePointer(session, event);
    });
    return canvas52.addEventListener('pointercancel', function (event) {
        __PS_MV_REG = [];
        return releasePointer(session, event);
    });
};
function watchDragHint(session) {
    return window.addEventListener('scroll', function () {
        __PS_MV_REG = [];
        return setDragHintHidden(session, true);
    });
};
function renderStaticFrame(session) {
    var renderer53 = session.renderer;
    if (renderer53) {
        var sizeSource54 = session.sizeSource;
        var size = sizeSource54.read();
        var canvas55 = session.canvas;
        resizeRenderer(renderer53, size);
        var progressSource56 = session.progressSource;
        var progress = progressSource56.read();
        var width57 = canvas55.width;
        var height58 = canvas55.height;
        var description = sceneDescription(0, progress, width57, height58, session.world, session.dragRotation);
        session.progress = progress;
        session.velocity = 0;
        __PS_MV_REG = [];
        return renderFrame(renderer53, { width : width57,
                                         height : height58,
                                         time : 0,
                                         progress : progress,
                                         velocity : 0,
                                         viewProjection : description.viewProjection,
                                         models : description.models
                                       });
    };
};
function animateP(session) {
    return session.running && session.visible && !session.reducedMotion;
};
function showStaticFrame(session) {
    if (session.running && session.visible && session.reducedMotion) {
        stopLoop(session);
        var done = null;
        var frame = function () {
            session.animation = null;
            if (session.running && session.visible && session.reducedMotion && session.renderer) {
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
function stepDrag(session, dt, now) {
    if (session.dragging && now - session.dragLastTime > 1000 * DRAGIDLESECONDS) {
        session.dragVelocity = [0, 0, 0];
    };
    if (session.dragging) {
        session.dragVelocity = decayVelocity(session.dragVelocity, dt, DRAGDECAYRATE);
    };
    if (session.coasting) {
        var speed = vectorLength(session.dragVelocity);
        if (speed < DRAGCOASTTHRESHOLD) {
            stopCoast(session);
        } else {
            var axis = normalize(session.dragVelocity);
            var delta = axisAngleQuaternion(axis, speed * dt);
            session.dragTarget = quaternionNormalize(quaternionMultiply(delta, session.dragTarget));
            session.dragVelocity = decayVelocity(session.dragVelocity, dt, DRAGDECAYRATE);
            if (vectorLength(session.dragVelocity) < DRAGCOASTTHRESHOLD) {
                stopCoast(session);
            };
        };
    };
    var rotation = session.dragRotation;
    var target = session.dragTarget;
    var alpha = 1 - Math.exp(-DRAGSLERPRATE * dt);
    __PS_MV_REG = [];
    return Math.abs(quaternionDot(rotation, target)) > 0.999999 ? (session.dragRotation = target) : (session.dragRotation = quaternionSlerp(rotation, target, alpha));
};
function startLoop(session) {
    session.last = performance.now();
    var frame = function (now) {
        if (session.running) {
            session.animation = null;
            resizeRenderer(session.renderer, session.sizeSource.read());
            var canvas59 = session.canvas;
            var dt = Math.max(0, Math.min(0.1, (now - session.last) / 1000));
            var rate = 1 - Math.exp(-6 * dt);
            var target = session.progressSource.read();
            var instant = (target - session.progress) / Math.max(dt, 0.0001);
            if (session.dragging && !dragEnabledP(session)) {
                endDrag(session);
                stopCoast(session);
            };
            session.last = now;
            session.progress += (target - session.progress) * rate;
            session.velocity += (instant - session.velocity) * rate;
            stepDrag(session, dt, now);
            if (!(session.dragging || session.coasting)) {
                session.spinSeconds += dt;
            };
            var width60 = canvas59.width;
            var height61 = canvas59.height;
            var seconds = session.spinSeconds;
            var description = sceneDescription(seconds, session.progress, width60, height61, session.world, session.dragRotation);
            renderFrame(session.renderer, { width : width60,
                                            height : height61,
                                            time : seconds,
                                            progress : session.progress,
                                            velocity : session.velocity,
                                            viewProjection : description.viewProjection,
                                            models : description.models
                                          });
            __PS_MV_REG = [];
            return animateP(session) ? (session.animation = requestAnimationFrame(frame)) : null;
        };
    };
    __PS_MV_REG = [];
    return session.animation = requestAnimationFrame(frame);
};
function measureSession(session) {
    var progressSource62 = session.progressSource;
    var sizeSource63 = session.sizeSource;
    if (progressSource62.measure) {
        progressSource62.measure();
    };
    sizeSource63.measure();
    if (session.renderer) {
        resizeRenderer(session.renderer, sizeSource63.read());
    };
    __PS_MV_REG = [];
    return session.running && session.visible && session.reducedMotion ? renderStaticFrame(session) : null;
};
function watchResize(session) {
    var measure = function () {
        __PS_MV_REG = [];
        return measureSession(session);
    };
    var canvas64 = session.canvas;
    var element65 = session.progressSource.element;
    var resizeObserver = window['ResizeObserver'];
    window.addEventListener('resize', measure);
    if (resizeObserver) {
        var observer = new resizeObserver(measure);
        session.resizeObserver = observer;
        observer.observe(canvas64);
        __PS_MV_REG = [];
        return element65 ? observer.observe(element65) : observer.observe(document.documentElement);
    };
};
function watchMotion(session) {
    var query = session.motionQuery;
    if (query && query.addEventListener) {
        return query.addEventListener('change', function () {
            session.reducedMotion = query.matches ? true : false;
            if (session.reducedMotion) {
                endDrag(session);
                stopCoast(session);
                session.dragRotation = session.dragTarget;
                stopLoop(session);
                __PS_MV_REG = [];
                return session.running ? showStaticFrame(session) : null;
            } else {
                if (session.running && session.visible) {
                    stopLoop(session);
                    __PS_MV_REG = [];
                    return startLoop(session);
                };
            };
        });
    };
};
function setSceneVisible(session, visible) {
    var next = visible ? true : false;
    if (session.visible !== next) {
        session.visible = next;
        if (next) {
            stopCoast(session);
            if (session.running) {
                session.last = performance.now();
                __PS_MV_REG = [];
                return session.reducedMotion ? showStaticFrame(session) : startLoop(session);
            };
        } else {
            endDrag(session);
            stopCoast(session);
            __PS_MV_REG = [];
            return stopLoop(session);
        };
    };
};
function watchVisibility(session) {
    var observerType = window['IntersectionObserver'];
    var element66 = session.progressSource.element;
    if (observerType && element66) {
        var observer = null;
        var observe = function () {
            if (observer) {
                observer.disconnect();
            };
            var rect = element66.getBoundingClientRect();
            var height = window.innerHeight || 1;
            var ratio = height / Math.max(rect.height, 1);
            var threshold = Math.max(0, Math.min(0.999, ratio - 0.001));
            observer = new observerType(function (entries) {
                var entry = entries[entries.length - 1];
                __PS_MV_REG = [];
                return entry ? setSceneVisible(session, entry.isIntersecting && entry.intersectionRatio >= threshold) : null;
            }, { threshold : threshold });
            session.visibilityObserver = observer;
            __PS_MV_REG = [];
            return observer.observe(element66);
        };
        observe();
        __PS_MV_REG = [];
        return window.addEventListener('resize', observe);
    };
};
function pauseSession(session) {
    endDrag(session);
    stopCoast(session);
    session.running = null;
    __PS_MV_REG = [];
    return stopLoop(session);
};
function resumeSession(session) {
    if (!session.running) {
        session.renderer = createRenderer(session.gl, session.canvas, session.world, session.settings, session.samples);
        stopCoast(session);
        session.last = performance.now();
        session.running = true;
        if (session.visible) {
            __PS_MV_REG = [];
            return session.reducedMotion ? showStaticFrame(session) : startLoop(session);
        };
    };
};
function showFallback() {
    var fallback = document.getElementById('scene-fallback');
    var root = document.documentElement;
    if (fallback) {
        fallback.hidden = false;
    };
    return root && root.classList ? root.classList.add('scene-failed') : null;
};
function start() {
    var _js68 = arguments.length;
    for (var n67 = 0; n67 < _js68; n67 += 2) {
        switch (arguments[n67]) {
        case 'canvas-id':
            canvasId = arguments[n67 + 1];
            break;
        case 'progress-element':
            progressElement = arguments[n67 + 1];
            break;
        case 'settings':
            settings = arguments[n67 + 1];
            break;
        case 'read-progress':
            readProgress = arguments[n67 + 1];
        };
    };
    var canvasId = 'undefined' === typeof canvasId ? 'scene' : canvasId;
    var progressElement = 'undefined' === typeof progressElement ? 'scene-spacer' : progressElement;
    var settings = 'undefined' === typeof settings ? makeSettings() : settings;
    var readProgress;
    var canvas = document.getElementById(canvasId);
    var attributes = { alpha : false, antialias : false };
    var gl = canvas && canvas.getContext('webgl2', attributes);
    if (gl == null) {
        showFallback();
        __PS_MV_REG = [];
        return null;
    } else {
        var samples = 1;
        var sizeSource = makeCanvasSizeReader(canvas);
        var progressSource = readProgress ? { read : readProgress, measure : null } : makeScrollReader(progressElement);
        var session = makeSession(canvas, gl, samples, settings, progressSource, sizeSource);
        try {
            session.renderer = createRenderer(gl, canvas, session.world, settings, samples);
            setDragHintHidden(session, false);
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
            watchDrag(session);
            watchDragHint(session);
            watchVisibility(session);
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
