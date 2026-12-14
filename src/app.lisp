(defun scroll-progress (element-id)
  (let* ((element (ps:chain document (get-element-by-id element-id)))
         (total (if element
                    (ps:@ element offset-height)
                    (ps:chain document document-element scroll-height)))
         (length (- total (ps:@ window inner-height))))
    (if (> length 0)
        (clamp (/ (ps:@ window scroll-y) length) 0 1)
        0)))

(defun canvas-size (canvas)
  (let* ((ratio (min (or (ps:@ window device-pixel-ratio) 1) 2))
         (width (max 1 (floor (* (ps:@ canvas client-width) ratio))))
         (height (max 1 (floor (* (ps:@ canvas client-height) ratio)))))
    (ps:create width width height height)))

(defun make-world (settings)
  (let ((scene (ps:@ settings scene)))
    (ps:create scene scene
               geometry (build-geometry)
               cells (build-cells (ps:@ scene divisions) (ps:@ scene shatter)))))

(defun create-renderer (gl canvas world settings samples)
  (ps:create gl gl
             canvas canvas
             mesh (make-mesh gl (ps:@ world geometry))
             quad (make-quad gl)
             scene-program (make-scene-program gl settings)
             pipeline (compile-pipeline gl settings (halftone-passes settings))
             scene-target (make-scene-target gl 1 1 samples)))

(defun resize-renderer (renderer)
  (let* ((gl (ps:@ renderer gl))
         (canvas (ps:@ renderer canvas))
         (size (canvas-size canvas)))
    (unless (= (ps:@ canvas width) (ps:@ size width))
      (setf (ps:@ canvas width) (ps:@ size width)))
    (unless (= (ps:@ canvas height) (ps:@ size height))
      (setf (ps:@ canvas height) (ps:@ size height)))
    (resize-scene-target gl (ps:@ renderer scene-target)
                         (ps:@ size width) (ps:@ size height))))

(defun draw-scene (renderer frame)
  (let ((gl (ps:@ renderer gl))
        (scene-program (ps:@ renderer scene-program))
        (models (ps:@ frame models)))
    (bind-scene-target gl (ps:@ renderer scene-target))
    (ps:chain gl (enable (ps:getprop gl "DEPTH_TEST")))
    (ps:chain gl (enable (ps:getprop gl "CULL_FACE")))
    (ps:chain gl (disable (ps:getprop gl "BLEND")))
    (ps:chain gl (clear (+ (ps:getprop gl "COLOR_BUFFER_BIT")
                           (ps:getprop gl "DEPTH_BUFFER_BIT"))))
    (ps:chain gl (use-program (ps:@ scene-program program)))
    (ps:chain gl (uniform-matrix4fv (ps:@ scene-program view-projection) false
                                    (ps:@ frame view-projection)))
    (bind-mesh gl (ps:@ scene-program program) (ps:@ renderer mesh))
    (dotimes (index (length models))
      (ps:chain gl (uniform-matrix4fv (ps:@ scene-program model) false
                                      (aref models index)))
      (ps:chain gl (draw-elements (ps:getprop gl "TRIANGLES")
                                  (ps:@ (ps:@ renderer mesh) count)
                                  (ps:getprop gl "UNSIGNED_SHORT") 0)))))

(defun render-frame (renderer frame)
  (let ((gl (ps:@ renderer gl)))
    (draw-scene renderer frame)
    (run-pipeline gl (ps:@ renderer pipeline) (ps:@ renderer quad)
                  (resolve-scene-target gl (ps:@ renderer scene-target))
                  (ps:@ renderer canvas)
                  frame)))

(defun make-session (canvas gl samples settings read-progress)
  (let ((now (ps:chain performance (now))))
    (ps:create canvas canvas
               gl gl
               samples samples
               settings settings
               read-progress read-progress
               world (make-world settings)
               renderer nil
               started now
               progress (funcall read-progress)
               velocity 0
               last now
               animation nil
               running t)))

(defun start-loop (session)
  (labels ((frame (now)
             (when (ps:@ session running)
               (setf (ps:@ session animation) nil)
               (resize-renderer (ps:@ session renderer))
               (let* ((canvas (ps:@ session canvas))
                      (dt (max 0 (min 0.1 (/ (- now (ps:@ session last)) 1000))))
                      (rate (- 1 (exp (* -6 dt))))
                      (seconds (/ (- now (ps:@ session started)) 1000))
                      (target (funcall (ps:@ session read-progress)))
                      (instant (/ (- target (ps:@ session progress)) (max dt 0.0001))))
                 (setf (ps:@ session last) now)
                 (setf (ps:@ session progress)
                       (+ (ps:@ session progress)
                          (* (- target (ps:@ session progress)) rate)))
                 (setf (ps:@ session velocity)
                       (+ (ps:@ session velocity)
                          (* (- instant (ps:@ session velocity)) rate)))
                 (let* ((width (ps:@ canvas width))
                        (height (ps:@ canvas height))
                        (description (scene-description seconds (ps:@ session progress)
                                                        width height (ps:@ session world))))
                   (render-frame (ps:@ session renderer)
                                 (ps:create width width
                                            height height
                                            time seconds
                                            progress (ps:@ session progress)
                                            velocity (ps:@ session velocity)
                                            subject (ps:@ description subject)
                                            view-projection (ps:@ description view-projection)
                                            models (ps:@ description models)))))
               (setf (ps:@ session animation) (request-animation-frame frame)))))
    (setf (ps:@ session animation) (request-animation-frame frame))))

(defun pause-session (session)
  (setf (ps:@ session running) nil)
  (when (ps:@ session animation)
    (ps:chain window (cancel-animation-frame (ps:@ session animation)))
    (setf (ps:@ session animation) nil)))

(defun resume-session (session)
  (unless (ps:@ session running)
    (setf (ps:@ session renderer)
          (create-renderer (ps:@ session gl) (ps:@ session canvas)
                           (ps:@ session world) (ps:@ session settings)
                           (ps:@ session samples)))
    (let ((now (ps:chain performance (now))))
      (setf (ps:@ session started) now)
      (setf (ps:@ session last) now))
    (setf (ps:@ session running) t)
    (start-loop session)))

(defun show-fallback ()
  (let ((fallback (ps:chain document (get-element-by-id "scene-fallback"))))
    (when fallback
      (setf (ps:@ fallback hidden) ps:false))))

(defun start (&key (canvas-id "scene")
                   (progress-element "scene-spacer")
                   (settings (make-settings))
                   (read-progress nil))
  (let* ((canvas (ps:chain document (get-element-by-id canvas-id)))
         (attributes (ps:create alpha ps:false antialias t))
         (gl (and canvas (ps:chain canvas (get-context "webgl2" attributes)))))
    (if (null gl)
        (progn
          (show-fallback)
          nil)
        (let* ((samples (max 1 (min 4 (ps:chain gl (get-parameter
                                                    (ps:getprop gl "MAX_SAMPLES"))))))
               (progress (or read-progress
                             (lambda () (scroll-progress progress-element))))
               (session (make-session canvas gl samples settings progress)))
          (ps:try
            (progn
              (setf (ps:@ session renderer)
                    (create-renderer gl canvas (ps:@ session world) settings samples))
              (ps:chain gl (clear-color 0 0 0 0))
              (ps:chain canvas
                        (add-event-listener
                         "webglcontextlost"
                         (lambda (event)
                           (ps:chain event (prevent-default))
                           (pause-session session))))
              (ps:chain canvas
                        (add-event-listener
                         "webglcontextrestored"
                         (lambda (event)
                           (resume-session session))))
              (start-loop session)
              session)
            (:catch (condition)
              (ps:chain console (error condition))
              (show-fallback)
              nil))))))
