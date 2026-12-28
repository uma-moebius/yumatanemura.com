(defun make-cover-settings ()
  (cover-settings-form))

(defparameter *cover-vertex-source*
  "attribute vec2 aPosition; void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }")

(defparameter *cover-fragment-source*
  (glsl
   "precision highp float;
uniform vec2 uResolution;
uniform float uPitch;
uniform float uProgress;
uniform float uPopSteps;
uniform float uPopGroup;
uniform float uPopJitter;
uniform float uPopBlob;
uniform float uPopNoiseScale;
uniform float uBand;
uniform float uShrinkSteps;
uniform float uExit;

"
   *pop-hash-source*
   "

"
   *pop-noise-source*
   "

"
   (radius-curve-source "0.71")
   "

void main() {
  float angle = radians(45.0);
  float c = cos(angle); float s = sin(angle);
  vec2 pixel = floor(gl_FragCoord.xy) + 0.5;
  vec2 offset = pixel - uResolution * 0.5;
  vec2 q = vec2(c * offset.x + s * offset.y, -s * offset.x + c * offset.y) / uPitch;
  vec2 cell = floor(q);
  float group = max(uPopGroup, 1.0);
  vec2 groupId = floor(cell / group);
  vec2 groupCenterQ = (groupId + 0.5) * group;
  vec2 groupCenter = uResolution * 0.5 + uPitch * vec2(c * groupCenterQ.x - s * groupCenterQ.y, s * groupCenterQ.x + c * groupCenterQ.y);
  float vertical = clamp(groupCenter.y / uResolution.y, 0.0, 1.0);
  float order = mix(vertical, 1.0 - vertical, uExit);
  float blob = popNoise(groupCenterQ * uPopNoiseScale + vec2(7.3, 4.1));
  float h = popHash(groupId + vec2(17.0, 31.0));
  float envelope = 4.0 * order * (1.0 - order);
  float rank = clamp(order + envelope * ((blob * 2.0 - 1.0) * uPopBlob + (h * 2.0 - 1.0) * uPopJitter), 0.0, 1.0);
  float stepped = (floor(rank * uPopSteps) + 1.0) / uPopSteps;
  float cutoff = (stepped + uBand) / (1.0 + uBand);
  float progress = mix(uProgress, 1.0 - uProgress, uExit);
  float alive = 1.0 - step(cutoff, progress);
  float edge = clamp((cutoff - progress) * (1.0 + uBand) / uBand, 0.0, 1.0);
  float edgeStep = floor(edge * uShrinkSteps) / uShrinkSteps;
  vec2 centerQ = cell + 0.5;
  vec2 center = uResolution * 0.5 + uPitch * vec2(c * centerQ.x - s * centerQ.y, s * centerQ.x + c * centerQ.y);
  float radius = radiusCurve(edgeStep) * uPitch;
  float dotMask = step(length(pixel - center), radius);
  float alpha = dotMask * alive;
  gl_FragColor = vec4(vec3(1.0) * alpha, alpha);
}"))

(defun fract (x)
  (- x (floor x)))

(defun pop-hash (x y)
  (fract (* (sin (+ (* x 127.1) (* y 311.7))) 43758.5453d0)))

(defun pop-noise (x y)
  (let* ((ix (floor x))
         (iy (floor y))
         (fx (- x ix))
         (fy (- y iy))
         (ux (* fx fx (- 3 (* 2 fx))))
         (uy (* fy fy (- 3 (* 2 fy))))
         (a (pop-hash ix iy))
         (b (pop-hash (+ ix 1) iy))
         (c (pop-hash ix (+ iy 1)))
         (d (pop-hash (+ ix 1) (+ iy 1))))
    (+ (* (+ (* a (- 1 ux)) (* b ux)) (- 1 uy))
       (* (+ (* c (- 1 ux)) (* d ux)) uy))))

(defun radius-curve (d)
  (let* ((dd (min (max d 0) 1))
         (u (min (max (/ (- dd 0.7) 0.3) 0) 1))
         (edge (* u u (- 3 (* 2 u))))
         (coefficient (if (< dd 0.7)
                          0.5
                          (+ 0.5 (* (- 0.71 0.5) edge)))))
    (* coefficient (sqrt dd))))

(defun cover-pitch (width cell-count)
  (max 1 (floor (+ (/ width (max cell-count 1)) 0.5))))

(defun cover-canvas-size (rect-width rect-height ratio max-ratio)
  (let* ((dpr (min (or ratio 1) max-ratio))
         (width (max 1 (ps:chain |Math| (round (* rect-width dpr)))))
         (height (max 1 (ps:chain |Math| (round (* rect-height dpr))))))
    (ps:create width width height height dpr dpr)))

(defun cover-enter-progress (pin top)
  (max 0 (min 1 (/ (- pin top) pin))))

(defun cover-exit-progress (exit-dist next-top)
  (max 0 (min 1 (- 1 (/ next-top exit-dist)))))

(defun cover-draw-key (width height progress exit-mode)
  (concatenate 'string width "x" height ":"
               (ps:chain progress (to-fixed 5)) ":"
               (if exit-mode 1 0)))

(defun cover-uniform-values (settings progress exit-mode pitch)
  (ps:create pitch pitch
             progress progress
             exit (if exit-mode 1 0)
             steps (ps:@ settings pop-steps)
             group (ps:@ settings pop-group)
             jitter (ps:@ settings jitter)
             blob (ps:@ settings blob)
             noise-scale (ps:@ settings pop-noise-scale)
             band (ps:@ settings band)
             shrink-steps (ps:@ settings shrink-steps)))

(defun cover-order (vertical exit)
  (+ vertical (* (- 1 (* 2 vertical)) exit)))

(defun cover-rank (order blob hash blob-weight jitter-weight)
  (let* ((envelope (* 4 order (- 1 order)))
         (rank (+ order (* envelope (+ (* (- (* blob 2) 1) blob-weight)
                                      (* (- (* hash 2) 1) jitter-weight))))))
    (min (max rank 0) 1)))

(defun cover-stepped (rank steps)
  (/ (+ (floor (* rank steps)) 1) steps))

(defun cover-cutoff (stepped band)
  (/ (+ stepped band) (+ 1 band)))

(defun cover-progress (progress exit)
  (+ progress (* (- 1 (* 2 progress)) exit)))

(defun cover-alive (cutoff progress)
  (if (>= progress cutoff) 0 1))

(defun cover-edge (cutoff progress band)
  (min (max (/ (* (- cutoff progress) (+ 1 band)) band) 0) 1))

(defun cover-edge-step (edge shrink-steps)
  (/ (floor (* edge shrink-steps)) shrink-steps))

(defun cover-radius (edge-step pitch)
  (* (radius-curve edge-step) pitch))

(defun hello-wipe-progress (raw settings)
  (max 0 (min 1 (/ (- raw 1) (ps:@ settings wipe)))))

(defun hello-exit-progress (exit-dist media-top)
  (- 1 (cover-exit-progress exit-dist media-top)))

(defun hello-mask-url (encoded)
  (concatenate 'string "url(\"data:image/svg+xml;base64," encoded "\")"))

(defun hello-mask (settings progress reverse rect viewport-width viewport-height ratio)
  (let* ((rect-width (ps:@ rect width))
         (rect-height (ps:@ rect height)))
    (if (or (<= rect-width 0) (<= rect-height 0))
        (ps:create count 0 svg "")
        (let* ((size (cover-canvas-size viewport-width viewport-height ratio
                                         (ps:@ settings max-dpr)))
               (dpr (ps:@ size dpr))
               (wd (ps:@ size width))
               (hd (ps:@ size height))
               (pitch (cover-pitch wd (ps:@ settings cell-count)))
               (lx0 (* (ps:@ rect left) dpr))
               (lx1 (* (ps:@ rect right) dpr))
               (ly0 (* (- viewport-height (ps:@ rect bottom)) dpr))
               (ly1 (* (- viewport-height (ps:@ rect top)) dpr))
               (cx0 (* wd 0.5))
               (cy0 (* hd 0.5))
               (c (ps:getprop |Math| "SQRT1_2"))
               (s (ps:getprop |Math| "SQRT1_2"))
               (mx (- (/ (+ lx0 lx1) 2) cx0))
               (my (- (/ (+ ly0 ly1) 2) cy0))
               (qx (/ (+ (* c mx) (* s my)) pitch))
               (qy (/ (+ (* (- s) mx) (* c my)) pitch))
               (pad (+ (ps:chain |Math| (hypot (/ (- lx1 lx0) 2)
                                               (/ (- ly1 ly0) 2)))
                       pitch))
               (range (+ (ceiling (/ pad pitch)) 1))
               (i-start (floor (- qx range)))
               (i-end (ceiling (+ qx range)))
               (j-start (floor (- qy range)))
               (j-end (ceiling (+ qy range)))
               (group (ps:@ settings pop-group))
               (noise-scale (ps:@ settings pop-noise-scale))
               (band (ps:@ settings band))
               (shrink-steps (ps:@ settings shrink-steps))
               (pop-steps (ps:@ settings pop-steps))
               (circles (array)))
          (dotimes (jj (+ (- j-end j-start) 1))
            (let ((j (+ j-start jj)))
              (dotimes (ii (+ (- i-end i-start) 1))
                (let* ((i (+ i-start ii))
                       (center-qx (+ i 0.5))
                       (center-qy (+ j 0.5))
                       (x (+ cx0 (* pitch (- (* c center-qx) (* s center-qy)))))
                       (y (+ cy0 (* pitch (+ (* s center-qx) (* c center-qy))))))
                  (unless (or (< x (- lx0 pitch))
                              (> x (+ lx1 pitch))
                              (< y (- ly0 pitch))
                              (> y (+ ly1 pitch)))
                    (let* ((gx (floor (/ i group)))
                           (gy (floor (/ j group)))
                           (gcx (* (+ gx 0.5) group))
                           (gcy (* (+ gy 0.5) group))
                           (gy-dot (+ cy0 (* pitch (+ (* s gcx) (* c gcy)))))
                           (vertical (max 0 (min 1 (/ gy-dot hd))))
                           (order (if reverse (- 1 vertical) vertical))
                           (blob (pop-noise (+ (* gcx noise-scale) 7.3)
                                            (+ (* gcy noise-scale) 4.1)))
                           (hash (pop-hash (+ gx 17) (+ gy 31)))
                           (rank (cover-rank order blob hash
                                             (ps:@ settings blob)
                                             (ps:@ settings jitter)))
                           (stepped (cover-stepped rank pop-steps))
                           (cutoff (cover-cutoff stepped band)))
                      (when (< progress cutoff)
                        (let* ((edge (cover-edge cutoff progress band))
                               (edge-step (cover-edge-step edge shrink-steps))
                               (radius (cover-radius edge-step pitch)))
                          (when (and (> radius 0.2)
                                     (not (or (< (+ x radius) lx0)
                                              (> (- x radius) lx1)
                                              (< (+ y radius) ly0)
                                              (> (- y radius) ly1))))
                            (let ((circle-x (- (/ x dpr) (ps:@ rect left)))
                                  (circle-y (- (- viewport-height (/ y dpr))
                                               (ps:@ rect top))))
                              (ps:chain circles
                                        (push
                                         (concatenate 'string
                                                      "<circle cx=\""
                                                      (ps:chain circle-x (to-fixed 2))
                                                      "\" cy=\""
                                                      (ps:chain circle-y (to-fixed 2))
                                                      "\" r=\""
                                                      (ps:chain (/ radius dpr) (to-fixed 2))
                                                      "\"/>")))))))))))))
          (if (= (ps:@ circles length) 0)
              (ps:create count 0 svg "")
              (let ((svg (concatenate 'string
                                      "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\""
                                      (ps:chain rect-width (to-fixed 2))
                                      "\" height=\""
                                      (ps:chain rect-height (to-fixed 2))
                                      "\" viewBox=\"0 0 "
                                      (ps:chain rect-width (to-fixed 2))
                                      " "
                                      (ps:chain rect-height (to-fixed 2))
                                      "\"><g fill=\"#000\">"
                                      (ps:chain circles (join ""))
                                      "</g></svg>")))
                (ps:create count (ps:@ circles length) svg svg)))))))
