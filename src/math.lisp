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
