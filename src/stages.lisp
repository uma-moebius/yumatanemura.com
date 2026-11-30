(defun ratio-stage (ratio)
  (ps:create kind "ratio" ratio ratio))

(defun grid-stage (angle)
  (ps:create kind "grid" angle angle))

(defun stage-key (stage mipmaps)
  (concatenate 'string
               (ps:@ stage kind)
               (if (string= (ps:@ stage kind) "grid")
                   ""
                   (ps:chain (ps:@ stage ratio) (to-string)))
               (if mipmaps "-mip" "-plain")))

(defun pitch-for (width cell-count)
  (max 1 (floor (+ (/ width (max cell-count 1)) 0.5))))

(defun stage-size (stage width height pitch)
  (if (string= (ps:@ stage kind) "grid")
      (let* ((angle (ps:@ stage angle))
             (cosine (abs (cos angle)))
             (sine (abs (sin angle)))
             (half-width (ceiling (/ (+ (* width cosine) (* height sine))
                                     (* 2 pitch))))
             (half-height (ceiling (/ (+ (* width sine) (* height cosine))
                                      (* 2 pitch)))))
        (ps:create width (* 2 half-width) height (* 2 half-height)))
      (let ((ratio (ps:@ stage ratio)))
        (ps:create width (max 1 (floor (+ (* width ratio) 0.5)))
                   height (max 1 (floor (+ (* height ratio) 0.5)))))))
