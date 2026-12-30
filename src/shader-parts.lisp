(in-package #:yumatanemura-com.build)

(defparameter *pop-hash-source*
  "float popHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}")

(defparameter *pop-noise-source*
  "float popNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float n00 = popHash(i);
  float n10 = popHash(i + vec2(1.0, 0.0));
  float n01 = popHash(i + vec2(0.0, 1.0));
  float n11 = popHash(i + vec2(1.0, 1.0));
  return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y);
}")

(defun radius-curve-source (end)
  (format nil "float radiusCurve(float darkness) {
  float d = clamp(darkness, 0.0, 1.0);
  float coefficient = d < 0.70
    ? 0.5
    : mix(0.5, ~A, smoothstep(0.70, 1.0, d));
  return coefficient * sqrt(d);
}" end))

(defun glsl-part-source (part)
  (cond
    ((stringp part) part)
    ((member part '(*pop-hash-source* *pop-noise-source*))
     (symbol-value part))
    ((and (consp part)
          (eq (first part) 'cover-uniforms-glsl)
          (null (rest part)))
     (cover-uniform-declarations))
    ((and (consp part)
          (eq (first part) 'radius-curve-source)
          (= (length part) 2)
          (stringp (second part)))
     (radius-curve-source (second part)))
    (t
     (error "Unsupported GLSL part: ~s" part))))

(ps:defpsmacro glsl (&rest parts)
  (apply #'concatenate 'string (mapcar #'glsl-part-source parts)))
