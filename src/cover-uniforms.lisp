(in-package #:yumatanemura-com.build)

(defparameter *cover-uniforms*
  '((:name "uResolution" :type :vec2 :key resolution :values (width height))
    (:name "uPitch" :type :float :key pitch :values (pitch))
    (:name "uProgress" :type :float :key progress :values (progress))
    (:name "uPopSteps" :type :float :key steps :values ((ps:@ settings pop-steps)))
    (:name "uPopGroup" :type :float :key group :values ((ps:@ settings pop-group)))
    (:name "uPopJitter" :type :float :key jitter :values ((ps:@ settings jitter)))
    (:name "uPopBlob" :type :float :key blob :values ((ps:@ settings blob)))
    (:name "uPopNoiseScale" :type :float :key noise-scale
     :values ((ps:@ settings pop-noise-scale)))
    (:name "uBand" :type :float :key band :values ((ps:@ settings band)))
    (:name "uShrinkSteps" :type :float :key shrink-steps
     :values ((ps:@ settings shrink-steps)))
    (:name "uExit" :type :float :key exit :values ((if exit-mode 1 0)))))

(defun cover-uniform-type-name (type)
  (ecase type
    (:float "float")
    (:vec2 "vec2")))

(defun cover-uniform-declarations ()
  (format nil "~{~a~^~%~}"
          (loop for uniform in *cover-uniforms*
                collect (format nil "uniform ~a ~a;"
                                (cover-uniform-type-name (getf uniform :type))
                                (getf uniform :name)))))

(defun cover-uniform-locations-form (gl program)
  `(ps:create
    ,@(loop for uniform in *cover-uniforms*
            for key = (getf uniform :key)
            append (list key
                         `(ps:chain ,gl
                                    (get-uniform-location ,program
                                                          ,(getf uniform :name)))))))

(defun cover-uniform-values-form ()
  `(ps:create
    ,@(loop for uniform in *cover-uniforms*
            for key = (getf uniform :key)
            for values = (getf uniform :values)
            append (list key
                         (ecase (getf uniform :type)
                           (:float (first values))
                           (:vec2 `(array ,@values)))))))

(defun cover-uniform-setters-form (gl locations values)
  `(progn
     ,@(loop for uniform in *cover-uniforms*
             for key = (getf uniform :key)
             collect (ecase (getf uniform :type)
                       (:float
                        `(ps:chain ,gl
                                   (uniform1f (ps:@ ,locations ,key)
                                              (ps:@ ,values ,key))))
                       (:vec2
                        `(ps:chain ,gl
                                   (uniform2f (ps:@ ,locations ,key)
                                              (ps:@ ,values ,key 0)
                                              (ps:@ ,values ,key 1))))))))
