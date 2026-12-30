(defun scroll-length (element)
  (let ((total (if element
                   (ps:@ element offset-height)
                   (ps:chain document document-element scroll-height))))
    (max 0 (- total (ps:@ window inner-height)))))

(defun scroll-progress-at (length)
  (if (> length 0)
      (clamp (/ (ps:@ window scroll-y) length) 0 1)
      0))

(defun scroll-progress (element-id)
  (scroll-progress-at
   (scroll-length (ps:chain document (get-element-by-id element-id)))))

(defun make-scroll-reader (element-id)
  (let ((element (ps:chain document (get-element-by-id element-id)))
        (length 0))
    (labels ((measure ()
               (setf length (scroll-length element)))
             (read ()
               (scroll-progress-at length)))
      (measure)
      (ps:create read read measure measure element element))))

(defun canvas-size (canvas)
  (let* ((ratio (min (or (ps:@ window device-pixel-ratio) 1) 2))
         (width (max 1 (floor (* (ps:@ canvas client-width) ratio))))
         (height (max 1 (floor (* (ps:@ canvas client-height) ratio)))))
    (ps:create width width height height)))

(defun make-canvas-size-reader (canvas)
  (let ((size (canvas-size canvas)))
    (labels ((measure ()
               (let ((next (canvas-size canvas)))
                 (setf (ps:@ size width) (ps:@ next width))
                 (setf (ps:@ size height) (ps:@ next height))))
             (read ()
               size))
      (ps:create read read measure measure))))

(defun make-world (settings)
  (let* ((scene (ps:@ settings scene))
         (cells (build-cells (ps:@ scene divisions) (ps:@ scene shatter))))
    (ps:create scene scene
               geometry (build-geometry)
               cells cells
               onset-scale (cell-onset-scale cells (ps:@ scene divisions)
                                            (ps:@ scene erosion)))))

(defun create-renderer (gl canvas world settings samples)
  (ps:create gl gl
             canvas canvas
             mesh (make-mesh gl (ps:@ world geometry))
             quad (make-quad gl)
             scene-program (make-scene-program gl settings)
             pipeline (compile-pipeline gl settings (halftone-passes settings))
             scene-target (make-scene-target gl 1 1 samples)))

(defun resize-renderer (renderer size)
  (let* ((gl (ps:@ renderer gl))
         (canvas (ps:@ renderer canvas)))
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

(defparameter *drag-slerp-rate* 15)
(defparameter *drag-decay-rate* 5)
(defparameter *drag-max-speed* 8)
(defparameter *drag-coast-threshold* 0.12)
(defparameter *drag-idle-seconds* 0.12)

(defun make-motion-query ()
  (when (ps:@ window match-media)
    (ps:chain window (match-media "(prefers-reduced-motion: reduce)"))))

(defun make-session (canvas gl samples settings progress-source size-source)
  (let* ((now (ps:chain performance (now)))
         (motion-query (make-motion-query))
         (reduced-motion (if (and motion-query (ps:@ motion-query matches))
                             t
                             ps:false))
         (drag-hint (ps:chain document (get-element-by-id "drag-hint"))))
    (ps:create canvas canvas
               gl gl
               samples samples
               settings settings
               progress-source progress-source
               size-source size-source
               world (make-world settings)
               renderer nil
               progress (funcall (ps:@ progress-source read))
               velocity 0
               last now
               spin-seconds 0
               drag-rotation (array 0 0 0 1)
               drag-target (array 0 0 0 1)
               drag-velocity (array 0 0 0)
               coasting ps:false
               dragging ps:false
               drag-pointer-id nil
               drag-pointer-type nil
               drag-origin nil
               drag-vector nil
               drag-last-time now
               animation nil
               resize-observer nil
               visibility-observer nil
               motion-query motion-query
               reduced-motion reduced-motion
               drag-hint drag-hint
               visible t
               running t)))

(defun stop-loop (session)
  (when (ps:@ session animation)
    (ps:chain window (cancel-animation-frame (ps:@ session animation)))
    (setf (ps:@ session animation) nil)))

(defun drag-progress (session)
  (funcall (ps:@ (ps:@ session progress-source) read)))

(defun drag-enabled-p (session)
  (< (drag-progress session)
     (ps:@ (ps:@ (ps:@ session settings) scene) morph spread-start)))

(defun pointer-vector (canvas event)
  (let* ((rect (ps:chain canvas (get-bounding-client-rect)))
         (width (if (> (ps:@ rect width) 0) (ps:@ rect width) 1))
         (height (if (> (ps:@ rect height) 0) (ps:@ rect height) 1))
         (x (- (* (/ (- (ps:@ event client-x) (ps:@ rect left)) width) 2) 1))
         (y (- 1 (* (/ (- (ps:@ event client-y) (ps:@ rect top)) height) 2))))
    (arcball-vector x y)))

(defun stop-coast (session)
  (setf (ps:@ session coasting) ps:false)
  (setf (ps:@ session drag-velocity) (array 0 0 0)))

(defun end-drag (session)
  (let ((canvas (ps:@ session canvas))
        (pointer-id (ps:@ session drag-pointer-id)))
    (when (and canvas (not (null pointer-id)) (ps:@ canvas release-pointer-capture))
      (when (and (ps:@ canvas has-pointer-capture)
                 (ps:chain canvas (has-pointer-capture pointer-id)))
        (ps:try (ps:chain canvas (release-pointer-capture pointer-id))
                (:catch (condition) nil))))
    (setf (ps:@ session dragging) ps:false)
    (setf (ps:@ session drag-pointer-id) nil)
    (setf (ps:@ session drag-pointer-type) nil)
    (setf (ps:@ session drag-origin) nil)
    (setf (ps:@ session drag-vector) nil)
    (when (and canvas (ps:@ canvas class-list))
      (ps:chain canvas class-list (remove "is-dragging")))))

(defun set-drag-hint-hidden (session hidden)
  (let ((hint (ps:@ session drag-hint)))
    (when hint
      (setf (ps:@ hint hidden) hidden))))

(defun begin-pointer (session event)
  (let ((canvas (ps:@ session canvas)))
    (when (and (or (not (string= (ps:@ event pointer-type) "mouse"))
                   (= (ps:@ event button) 0))
               (null (ps:@ session drag-pointer-id))
               (drag-enabled-p session))
      (setf (ps:@ session drag-pointer-id) (ps:@ event pointer-id))
      (setf (ps:@ session drag-pointer-type) (ps:@ event pointer-type))
      (setf (ps:@ session drag-origin)
            (array (ps:@ event client-x) (ps:@ event client-y)))
      (setf (ps:@ session drag-vector) (pointer-vector canvas event))
      (stop-coast session)
      (setf (ps:@ session dragging) ps:false))))

(defun move-pointer (session event)
  (let ((canvas (ps:@ session canvas)))
    (when (and (not (null (ps:@ session drag-pointer-id)))
               (= (ps:@ event pointer-id) (ps:@ session drag-pointer-id)))
      (if (not (drag-enabled-p session))
          (progn (end-drag session) (stop-coast session))
          (let* ((origin (ps:@ session drag-origin))
                 (dx (- (ps:@ event client-x) (aref origin 0)))
                 (dy (- (ps:@ event client-y) (aref origin 1)))
                 (distance (ps:chain |Math| (hypot dx dy)))
                 (mouse (string= (ps:@ session drag-pointer-type) "mouse")))
            (when (or (ps:@ session dragging)
                      (if mouse
                          (>= distance 2)
                          (and (> (abs dx) (abs dy)) (>= distance 8))))
              (let ((next (pointer-vector canvas event))
                    (now (ps:chain performance (now))))
                (if (not (ps:@ session dragging))
                    (progn
                      (setf (ps:@ session dragging) t)
                      (setf (ps:@ session drag-vector) next)
                      (stop-coast session)
                      (setf (ps:@ session drag-last-time) now)
                      (set-drag-hint-hidden session t)
                      (when (ps:@ canvas class-list)
                        (ps:chain canvas class-list (add "is-dragging")))
                      (when (ps:@ canvas set-pointer-capture)
                        (ps:try (ps:chain canvas (set-pointer-capture (ps:@ event pointer-id)))
                                (:catch (condition) nil))))
                    (let* ((previous (ps:@ session drag-vector))
                           (delta (arcball-delta previous next))
                           (dt (max 0.001 (/ (- now (ps:@ session drag-last-time)) 1000))))
                      (setf (ps:@ session drag-target)
                            (quaternion-normalize
                             (quaternion-multiply delta (ps:@ session drag-target))))
                      (setf (ps:@ session drag-vector) next)
                      (setf (ps:@ session drag-last-time) now)
                      (if (ps:@ session reduced-motion)
                          (progn
                            (setf (ps:@ session drag-rotation)
                                  (ps:@ session drag-target))
                            (stop-coast session))
                          (let* ((sample (angular-velocity delta dt *drag-max-speed*)))
                            (setf (ps:@ session drag-velocity)
                                  (blend-velocity (ps:@ session drag-velocity)
                                                  sample 0.5)))))))
              (when (and (ps:@ session reduced-motion)
                         (ps:@ session renderer))
                (render-static-frame session))
              (ps:chain event (prevent-default))))))))

(defun release-pointer (session event)
  (when (and (not (null (ps:@ session drag-pointer-id)))
             (= (ps:@ event pointer-id) (ps:@ session drag-pointer-id)))
    (if (ps:@ session reduced-motion)
        (progn (end-drag session) (stop-coast session))
        (let ((speed (vector-length (ps:@ session drag-velocity))))
          (end-drag session)
          (if (>= speed *drag-coast-threshold*)
              (setf (ps:@ session coasting) t)
              (stop-coast session))))))

(defun watch-drag (session)
  (let ((canvas (ps:@ session canvas)))
    (ps:chain canvas
              (add-event-listener "pointerdown"
                                  (lambda (event) (begin-pointer session event))))
    (ps:chain canvas
              (add-event-listener "pointermove"
                                  (lambda (event) (move-pointer session event))))
    (ps:chain canvas
              (add-event-listener "pointerup"
                                  (lambda (event) (release-pointer session event))))
    (ps:chain canvas
              (add-event-listener "pointercancel"
                                  (lambda (event) (release-pointer session event))))))

(defun watch-drag-hint (session)
  (ps:chain window
            (add-event-listener "scroll"
                                (lambda ()
                                  (set-drag-hint-hidden session t)))))

(defun render-static-frame (session)
  (let ((renderer (ps:@ session renderer)))
    (when renderer
      (let* ((size-source (ps:@ session size-source))
             (size (funcall (ps:@ size-source read)))
             (canvas (ps:@ session canvas)))
        (resize-renderer renderer size)
        (let* ((progress-source (ps:@ session progress-source))
               (progress (funcall (ps:@ progress-source read)))
               (width (ps:@ canvas width))
               (height (ps:@ canvas height))
               (description (scene-description 0 progress width height
                                               (ps:@ session world)
                                               (ps:@ session drag-rotation))))
          (setf (ps:@ session progress) progress)
          (setf (ps:@ session velocity) 0)
          (render-frame renderer
                        (ps:create width width
                                   height height
                                   time 0
                                   progress progress
                                   velocity 0
                                   view-projection (ps:@ description view-projection)
                                   models (ps:@ description models))))))))

(defun animate-p (session)
  (and (ps:@ session running)
       (ps:@ session visible)
       (not (ps:@ session reduced-motion))))

(defun show-static-frame (session)
  (when (and (ps:@ session running)
             (ps:@ session visible)
             (ps:@ session reduced-motion))
    (stop-loop session)
    (let ((done nil))
      (labels ((frame ()
                 (setf (ps:@ session animation) nil)
                 (when (and (ps:@ session running)
                            (ps:@ session visible)
                            (ps:@ session reduced-motion)
                            (ps:@ session renderer))
                   (render-static-frame session))
                 (setf done t)))
        (let ((animation (request-animation-frame frame)))
          (unless done
            (setf (ps:@ session animation) animation)))))))

(defun step-drag (session dt now)
  (when (and (ps:@ session dragging)
             (> (- now (ps:@ session drag-last-time))
                (* 1000 *drag-idle-seconds*)))
    (setf (ps:@ session drag-velocity) (array 0 0 0)))
  (when (ps:@ session dragging)
    (setf (ps:@ session drag-velocity)
          (decay-velocity (ps:@ session drag-velocity) dt *drag-decay-rate*)))
  (when (ps:@ session coasting)
    (let ((speed (vector-length (ps:@ session drag-velocity))))
      (if (< speed *drag-coast-threshold*)
          (stop-coast session)
          (let* ((axis (normalize (ps:@ session drag-velocity)))
                 (delta (axis-angle-quaternion axis (* speed dt))))
            (setf (ps:@ session drag-target)
                  (quaternion-normalize
                   (quaternion-multiply delta (ps:@ session drag-target))))
            (setf (ps:@ session drag-velocity)
                  (decay-velocity (ps:@ session drag-velocity) dt *drag-decay-rate*))
            (when (< (vector-length (ps:@ session drag-velocity))
                     *drag-coast-threshold*)
              (stop-coast session))))))
  (let* ((rotation (ps:@ session drag-rotation))
         (target (ps:@ session drag-target))
         (alpha (- 1 (exp (* (- *drag-slerp-rate*) dt)))))
    (if (> (abs (quaternion-dot rotation target)) 0.999999)
        (setf (ps:@ session drag-rotation) target)
        (setf (ps:@ session drag-rotation)
              (quaternion-slerp rotation target alpha)))))

(defun start-loop (session)
  (setf (ps:@ session last) (ps:chain performance (now)))
  (labels ((frame (now)
             (when (ps:@ session running)
               (setf (ps:@ session animation) nil)
               (resize-renderer (ps:@ session renderer)
                                (funcall (ps:@ (ps:@ session size-source) read)))
               (let* ((canvas (ps:@ session canvas))
                      (dt (max 0 (min 0.1 (/ (- now (ps:@ session last)) 1000))))
                      (rate (- 1 (exp (* -6 dt))))
                      (target (funcall (ps:@ (ps:@ session progress-source) read)))
                      (instant (/ (- target (ps:@ session progress)) (max dt 0.0001))))
                 (when (and (ps:@ session dragging)
                            (not (drag-enabled-p session)))
                   (end-drag session)
                   (stop-coast session))
                 (setf (ps:@ session last) now)
                 (setf (ps:@ session progress)
                       (+ (ps:@ session progress)
                          (* (- target (ps:@ session progress)) rate)))
                 (setf (ps:@ session velocity)
                       (+ (ps:@ session velocity)
                          (* (- instant (ps:@ session velocity)) rate)))
                 (step-drag session dt now)
                 (unless (or (ps:@ session dragging) (ps:@ session coasting))
                   (setf (ps:@ session spin-seconds)
                         (+ (ps:@ session spin-seconds) dt)))
                 (let* ((width (ps:@ canvas width))
                        (height (ps:@ canvas height))
                        (seconds (ps:@ session spin-seconds))
                        (description (scene-description
                                      seconds (ps:@ session progress)
                                      width height (ps:@ session world)
                                      (ps:@ session drag-rotation))))
                   (render-frame (ps:@ session renderer)
                                 (ps:create width width
                                            height height
                                            time seconds
                                            progress (ps:@ session progress)
                                            velocity (ps:@ session velocity)
                                            view-projection (ps:@ description view-projection)
                                            models (ps:@ description models)))))
               (when (animate-p session)
                 (setf (ps:@ session animation) (request-animation-frame frame))))))
    (setf (ps:@ session animation) (request-animation-frame frame))))

(defun measure-session (session)
  (let ((progress-source (ps:@ session progress-source))
        (size-source (ps:@ session size-source)))
    (when (ps:@ progress-source measure)
      (funcall (ps:@ progress-source measure)))
    (funcall (ps:@ size-source measure))
    (when (ps:@ session renderer)
      (resize-renderer (ps:@ session renderer)
                       (funcall (ps:@ size-source read))))
    (when (and (ps:@ session running)
               (ps:@ session visible)
               (ps:@ session reduced-motion))
      (render-static-frame session))))

(defun watch-resize (session)
  (let ((measure (lambda () (measure-session session)))
        (canvas (ps:@ session canvas))
        (element (ps:@ (ps:@ session progress-source) element))
        (resize-observer (ps:getprop window "ResizeObserver")))
    (ps:chain window (add-event-listener "resize" measure))
    (when resize-observer
      (let ((observer (ps:new (resize-observer measure))))
        (setf (ps:@ session resize-observer) observer)
        (ps:chain observer (observe canvas))
        (if element
            (ps:chain observer (observe element))
            (ps:chain observer (observe (ps:@ document document-element))))))))

(defun watch-motion (session)
  (let ((query (ps:@ session motion-query)))
    (when (and query (ps:@ query add-event-listener))
      (ps:chain query
                (add-event-listener
                 "change"
                 (lambda ()
                   (setf (ps:@ session reduced-motion)
                         (if (ps:@ query matches) t ps:false))
                   (if (ps:@ session reduced-motion)
                       (progn
                         (end-drag session)
                         (stop-coast session)
                         (setf (ps:@ session drag-rotation)
                               (ps:@ session drag-target))
                         (stop-loop session)
                         (when (ps:@ session running)
                           (show-static-frame session)))
                       (when (and (ps:@ session running)
                                  (ps:@ session visible))
                         (stop-loop session)
                         (start-loop session)))))))))

(defun set-scene-visible (session visible)
  (let ((next (if visible t ps:false)))
    (unless (eq (ps:@ session visible) next)
      (setf (ps:@ session visible) next)
      (if next
          (progn
            (stop-coast session)
            (when (ps:@ session running)
              (setf (ps:@ session last) (ps:chain performance (now)))
              (if (ps:@ session reduced-motion)
                  (show-static-frame session)
                  (start-loop session))))
          (progn
            (end-drag session)
            (stop-coast session)
            (stop-loop session))))))

(defun watch-visibility (session)
  (let ((observer-type (ps:getprop window "IntersectionObserver"))
        (element (ps:@ (ps:@ session progress-source) element)))
    (when (and observer-type element)
      (let ((observer nil))
        (labels ((observe ()
                   (when observer
                     (ps:chain observer (disconnect)))
                   (let* ((rect (ps:chain element (get-bounding-client-rect)))
                          (height (or (ps:@ window inner-height) 1))
                          (ratio (/ height (max (ps:@ rect height) 1)))
                          ;; Keep animating through the scroll range, then pause once it ends.
                          (threshold (max 0 (min 0.999 (- ratio 0.001)))))
                     (setf observer
                           (ps:new (observer-type
                                    (lambda (entries)
                                      (let ((entry (aref entries
                                                         (- (length entries) 1))))
                                        (when entry
                                          (set-scene-visible
                                           session
                                           (and (ps:@ entry is-intersecting)
                                                (>= (ps:@ entry intersection-ratio)
                                                    threshold))))))
                                    (ps:create threshold threshold))))
                     (setf (ps:@ session visibility-observer) observer)
                     (ps:chain observer (observe element)))))
          (observe)
          (ps:chain window (add-event-listener "resize" observe)))))))

(defun pause-session (session)
  (end-drag session)
  (stop-coast session)
  (setf (ps:@ session running) nil)
  (stop-loop session))

(defun resume-session (session)
  (unless (ps:@ session running)
    (setf (ps:@ session renderer)
          (create-renderer (ps:@ session gl) (ps:@ session canvas)
                           (ps:@ session world) (ps:@ session settings)
                           (ps:@ session samples)))
    (stop-coast session)
    (setf (ps:@ session last) (ps:chain performance (now)))
    (setf (ps:@ session running) t)
    (when (ps:@ session visible)
      (if (ps:@ session reduced-motion)
          (show-static-frame session)
          (start-loop session)))))

(defun show-fallback ()
  (let ((fallback (ps:chain document (get-element-by-id "scene-fallback")))
        (root (ps:@ document document-element)))
    (when fallback
      (setf (ps:@ fallback hidden) ps:false))
    (when (and root (ps:@ root class-list))
      (ps:chain root class-list (add "scene-failed")))))

(defun start (&key (canvas-id "scene")
                   (progress-element "scene-spacer")
                   (settings (make-settings))
                   (read-progress nil))
  (let* ((canvas (ps:chain document (get-element-by-id canvas-id)))
         (attributes (ps:create alpha ps:false antialias ps:false))
         (gl (and canvas (ps:chain canvas (get-context "webgl2" attributes)))))
    (if (null gl)
        (progn
          (show-fallback)
          nil)
        (let* ((samples 1)
               (size-source (make-canvas-size-reader canvas))
               (progress-source (if read-progress
                                    (ps:create read read-progress measure nil)
                                    (make-scroll-reader progress-element)))
               (session (make-session canvas gl samples settings
                                      progress-source size-source)))
          (ps:try
            (progn
              (setf (ps:@ session renderer)
                    (create-renderer gl canvas (ps:@ session world) settings samples))
              (set-drag-hint-hidden session ps:false)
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
              (watch-resize session)
              (watch-motion session)
              (watch-drag session)
              (watch-drag-hint session)
              (watch-visibility session)
              (if (ps:@ session reduced-motion)
                  (show-static-frame session)
                  (start-loop session))
              session)
            (:catch (condition)
              (ps:chain console (error condition))
              (show-fallback)
              nil))))))
