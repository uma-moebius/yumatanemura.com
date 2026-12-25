(defun clamp (value low high)
  (min (max value low) high))

(defun smooth-step (edge0 edge1 value)
  (let ((ratio (clamp (/ (- value edge0) (- edge1 edge0)) 0 1)))
    (* ratio ratio (- 3 (* 2 ratio)))))

(defun multiply (a b)
  (let ((out (ps:new (|Float32Array| 16))))
    (dotimes (column 4)
      (dotimes (row 4)
        (let ((sum 0))
          (dotimes (k 4)
            (incf sum (* (aref a (+ (* k 4) row))
                         (aref b (+ (* column 4) k)))))
          (setf (aref out (+ (* column 4) row)) sum))))
    out))

(defun perspective (field-of-view aspect near far)
  (let ((f (/ 1 (tan (/ field-of-view 2)))))
    (ps:new (|Float32Array|
             (array (/ f aspect) 0 0 0
                    0 f 0 0
                    0 0 (/ (+ far near) (- near far)) -1
                    0 0 (/ (* 2 far near) (- near far)) 0)))))

(defun normalize (vector)
  (let ((length (ps:chain |Math| (hypot (aref vector 0) (aref vector 1) (aref vector 2)))))
    (ps:chain vector (map (lambda (value) (/ value length))))))

(defun cross (a b)
  (array (- (* (aref a 1) (aref b 2)) (* (aref a 2) (aref b 1)))
         (- (* (aref a 2) (aref b 0)) (* (aref a 0) (aref b 2)))
         (- (* (aref a 0) (aref b 1)) (* (aref a 1) (aref b 0)))))

(defun dot-product (a b)
  (+ (* (aref a 0) (aref b 0))
     (* (aref a 1) (aref b 1))
     (* (aref a 2) (aref b 2))))

(defun look-at (eye target up)
  (let* ((z (normalize (array (- (aref eye 0) (aref target 0))
                              (- (aref eye 1) (aref target 1))
                              (- (aref eye 2) (aref target 2)))))
         (x (normalize (cross up z)))
         (y (cross z x)))
    (ps:new (|Float32Array|
             (array (aref x 0) (aref y 0) (aref z 0) 0
                    (aref x 1) (aref y 1) (aref z 1) 0
                    (aref x 2) (aref y 2) (aref z 2) 0
                    (- (dot-product x eye)) (- (dot-product y eye))
                    (- (dot-product z eye)) 1)))))

(defun translation (x y z)
  (ps:new (|Float32Array|
           (array 1 0 0 0
                  0 1 0 0
                  0 0 1 0
                  x y z 1))))

(defun scaling (factor)
  (ps:new (|Float32Array|
           (array factor 0 0 0
                  0 factor 0 0
                  0 0 factor 0
                  0 0 0 1))))

(defun rotation-x (angle)
  (let ((c (cos angle))
        (s (sin angle)))
    (ps:new (|Float32Array|
             (array 1 0 0 0
                    0 c s 0
                    0 (- s) c 0
                    0 0 0 1)))))

(defun rotation-y (angle)
  (let ((c (cos angle))
        (s (sin angle)))
    (ps:new (|Float32Array|
             (array c 0 (- s) 0
                    0 1 0 0
                    s 0 c 0
                    0 0 0 1)))))

(defun axis-angle-quaternion (axis angle)
  (let ((half (/ angle 2))
        (s (sin (/ angle 2))))
    (array (* (aref axis 0) s)
           (* (aref axis 1) s)
           (* (aref axis 2) s)
           (cos half))))

(defun quaternion-multiply (a b)
  (array (+ (* (aref a 3) (aref b 0))
            (* (aref a 0) (aref b 3))
            (* (aref a 1) (aref b 2))
            (- (* (aref a 2) (aref b 1))))
         (+ (* (aref a 3) (aref b 1))
            (- (* (aref a 0) (aref b 2)))
            (* (aref a 1) (aref b 3))
            (* (aref a 2) (aref b 0)))
         (+ (* (aref a 3) (aref b 2))
            (* (aref a 0) (aref b 1))
            (- (* (aref a 1) (aref b 0)))
            (* (aref a 2) (aref b 3)))
         (- (* (aref a 3) (aref b 3))
            (* (aref a 0) (aref b 0))
            (* (aref a 1) (aref b 1))
            (* (aref a 2) (aref b 2)))))

(defun quaternion-matrix (q)
  (let ((x (aref q 0))
        (y (aref q 1))
        (z (aref q 2))
        (w (aref q 3)))
    (ps:new (|Float32Array|
             (array (- 1 (* 2 (+ (* y y) (* z z))))
                    (* 2 (+ (* x y) (* z w)))
                    (* 2 (- (* x z) (* y w)))
                    0
                    (* 2 (- (* x y) (* z w)))
                    (- 1 (* 2 (+ (* x x) (* z z))))
                    (* 2 (+ (* y z) (* x w)))
                    0
                    (* 2 (+ (* x z) (* y w)))
                    (* 2 (- (* y z) (* x w)))
                    (- 1 (* 2 (+ (* x x) (* y y))))
                    0
                    0 0 0 1)))))

(defun quaternion-normalize (q)
  (let ((length (sqrt (+ (* (aref q 0) (aref q 0))
                         (* (aref q 1) (aref q 1))
                         (* (aref q 2) (aref q 2))
                         (* (aref q 3) (aref q 3))))))
    (if (> length 0)
        (array (/ (aref q 0) length)
               (/ (aref q 1) length)
               (/ (aref q 2) length)
               (/ (aref q 3) length))
        (array 0 0 0 1))))

(defun arcball-vector (x y)
  (let ((radius-squared (+ (* x x) (* y y))))
    (if (<= radius-squared 1)
        (array x y (sqrt (- 1 radius-squared)))
        (let ((length (sqrt radius-squared)))
          (array (/ x length) (/ y length) 0)))))

(defun arcball-delta (from to)
  (let* ((axis (cross from to))
         (dot (dot-product from to))
         (w (+ 1 dot))
         (length (sqrt (+ (* (aref axis 0) (aref axis 0))
                          (* (aref axis 1) (aref axis 1))
                          (* (aref axis 2) (aref axis 2))
                          (* w w)))))
    (if (< length 1e-9)
        (if (> dot 1e-9)
            (array 0 0 0 1)
            (let* ((candidate (cross from (array 0 1 0)))
                   (fallback (cross from (array 1 0 0)))
                   (perpendicular
                     (if (> (dot-product candidate candidate) 1e-6)
                         candidate
                         fallback)))
              (quaternion-normalize
               (array (aref perpendicular 0)
                      (aref perpendicular 1)
                      (aref perpendicular 2)
                      0))))
        (array (/ (aref axis 0) length)
               (/ (aref axis 1) length)
               (/ (aref axis 2) length)
               (/ w length)))))

(defun quaternion-dot (a b)
  (+ (* (aref a 0) (aref b 0))
     (* (aref a 1) (aref b 1))
     (* (aref a 2) (aref b 2))
     (* (aref a 3) (aref b 3))))

(defun quaternion-slerp (a b amount)
  (let* ((amount (clamp amount 0 1))
         (dot (quaternion-dot a b))
         (sign (if (< dot 0) -1 1))
         (dot (* dot sign))
         (bx (* sign (aref b 0)))
         (by (* sign (aref b 1)))
         (bz (* sign (aref b 2)))
         (bw (* sign (aref b 3))))
    (if (> dot 0.9995)
        (quaternion-normalize
         (array (+ (* (- 1 amount) (aref a 0)) (* amount bx))
                (+ (* (- 1 amount) (aref a 1)) (* amount by))
                (+ (* (- 1 amount) (aref a 2)) (* amount bz))
                (+ (* (- 1 amount) (aref a 3)) (* amount bw))))
        (let* ((theta (acos (clamp dot -1 1)))
               (sine (sin theta))
               (wa (/ (sin (* (- 1 amount) theta)) sine))
               (wb (/ (sin (* amount theta)) sine)))
          (quaternion-normalize
           (array (+ (* wa (aref a 0)) (* wb bx))
                  (+ (* wa (aref a 1)) (* wb by))
                  (+ (* wa (aref a 2)) (* wb bz))
                  (+ (* wa (aref a 3)) (* wb bw))))))))

(defun quaternion-axis-angle (q)
  (let* ((q (quaternion-normalize q))
         (q (if (< (aref q 3) 0)
                (array (- (aref q 0)) (- (aref q 1))
                       (- (aref q 2)) (- (aref q 3)))
                q))
         (w (clamp (aref q 3) -1 1))
         (angle (* 2 (acos w)))
         (sine (sqrt (max 0 (- 1 (* w w))))))
    (if (< sine 1e-6)
        (array 0 0 0 angle)
        (array (/ (aref q 0) sine)
               (/ (aref q 1) sine)
               (/ (aref q 2) sine)
               angle))))

(defun vector-length (v)
  (sqrt (+ (* (aref v 0) (aref v 0))
           (* (aref v 1) (aref v 1))
           (* (aref v 2) (aref v 2)))))

(defun angular-velocity (delta dt max-speed)
  (let* ((axis-angle (quaternion-axis-angle delta))
         (angle (aref axis-angle 3)))
    (if (<= angle 1e-9)
        (array 0 0 0)
        (let* ((speed (if (> dt 0.000001) (/ angle dt) 0))
               (clamped (min speed max-speed)))
          (array (* clamped (aref axis-angle 0))
                 (* clamped (aref axis-angle 1))
                 (* clamped (aref axis-angle 2)))))))

(defun blend-velocity (previous next blend)
  (let ((keep (- 1 blend)))
    (array (+ (* keep (aref previous 0)) (* blend (aref next 0)))
           (+ (* keep (aref previous 1)) (* blend (aref next 1)))
           (+ (* keep (aref previous 2)) (* blend (aref next 2))))))

(defun decay-velocity (velocity dt rate)
  (let ((factor (exp (- (* rate dt)))))
    (array (* factor (aref velocity 0))
           (* factor (aref velocity 1))
           (* factor (aref velocity 2)))))
