(defun setup-about-cover ()
  (when (and (not (= (ps:typeof window) "undefined"))
             (not (= (ps:typeof document) "undefined"))
             (= (ps:typeof (ps:@ window match-media)) "function")
             (= (ps:typeof (ps:@ window add-event-listener)) "function"))
    (let* ((root (ps:@ document document-element))
           (stage (ps:chain document (get-element-by-id "about-stage")))
           (cover (ps:chain document (get-element-by-id "about-cover"))))
      (when (and root
                 (ps:@ root class-list)
                 stage
                 (= (ps:typeof (ps:@ stage get-bounding-client-rect)) "function")
                 cover
                 (= (ps:typeof (ps:@ cover get-context)) "function"))
        (let ((query (ps:chain window
                               (match-media "(prefers-reduced-motion: reduce)"))))
          (when (and query (= (ps:typeof (ps:@ query matches)) "boolean"))
            (let ((settings (make-cover-settings))
                  (gl nil)
                  (program nil)
                  (locations nil)
                  (last-key "")
                  (failed nil))
              (labels
                  ((compile (type source)
                     (let ((shader (ps:chain gl (create-shader type))))
                       (if shader
                           (progn
                             (ps:chain gl (shader-source shader source))
                             (ps:chain gl (compile-shader shader))
                             (if (ps:chain gl
                                           (get-shader-parameter
                                            shader (ps:getprop gl "COMPILE_STATUS")))
                                 shader
                                 (progn
                                   (ps:chain gl (delete-shader shader))
                                   ps:false)))
                           ps:false)))
                   (init ()
                     (cond
                       (program t)
                       (failed ps:false)
                       (t
                        (ps:try
                          (let ((context
                                  (ps:chain cover
                                            (get-context
                                             "webgl2"
                                             (ps:create alpha t
                                                        premultiplied-alpha t
                                                        antialias ps:false
                                                        depth ps:false
                                                        stencil ps:false)))))
                            (if context
                                (progn
                                  (setf gl context)
                                  (let ((vertex
                                          (compile (ps:getprop gl "VERTEX_SHADER")
                                                   *cover-vertex-source*))
                                        (fragment
                                          (compile (ps:getprop gl "FRAGMENT_SHADER")
                                                   *cover-fragment-source*)))
                                    (if (and vertex fragment)
                                        (let ((prog (ps:chain gl (create-program))))
                                          (if prog
                                              (progn
                                                (ps:chain gl (attach-shader prog vertex))
                                                (ps:chain gl (attach-shader prog fragment))
                                                (ps:chain gl (link-program prog))
                                                (ps:chain gl (delete-shader vertex))
                                                (ps:chain gl (delete-shader fragment))
                                                (if (ps:chain gl
                                                              (get-program-parameter
                                                               prog
                                                               (ps:getprop gl "LINK_STATUS")))
                                                    (progn
                                                      (setf program prog)
                                                      (let ((buffer (ps:chain gl (create-buffer))))
                                                        (ps:chain gl
                                                                  (bind-buffer
                                                                   (ps:getprop gl "ARRAY_BUFFER")
                                                                   buffer))
                                                        (ps:chain gl
                                                                  (buffer-data
                                                                   (ps:getprop gl "ARRAY_BUFFER")
                                                                   (ps:new (|Float32Array|
                                                                            (array -1 -1 3 -1 -1 3)))
                                                                   (ps:getprop gl "STATIC_DRAW")))
                                                        (let ((position
                                                                (ps:chain gl
                                                                          (get-attrib-location
                                                                           program "aPosition"))))
                                                          (ps:chain gl
                                                                    (enable-vertex-attrib-array position))
                                                          (ps:chain gl
                                                                    (vertex-attrib-pointer
                                                                     position 2
                                                                     (ps:getprop gl "FLOAT")
                                                                     ps:false 0 0))
                                                          (ps:chain gl (disable (ps:getprop gl "DEPTH_TEST")))
                                                          (ps:chain gl (disable (ps:getprop gl "BLEND")))
                                                          (ps:chain gl (disable (ps:getprop gl "CULL_FACE")))
                                                          (setf locations
                                                                (ps:create
                                                                 resolution
                                                                 (ps:chain gl (get-uniform-location program "uResolution"))
                                                                 pitch
                                                                 (ps:chain gl (get-uniform-location program "uPitch"))
                                                                 progress
                                                                 (ps:chain gl (get-uniform-location program "uProgress"))
                                                                 steps
                                                                 (ps:chain gl (get-uniform-location program "uPopSteps"))
                                                                 group
                                                                 (ps:chain gl (get-uniform-location program "uPopGroup"))
                                                                 jitter
                                                                 (ps:chain gl (get-uniform-location program "uPopJitter"))
                                                                 blob
                                                                 (ps:chain gl (get-uniform-location program "uPopBlob"))
                                                                 noise-scale
                                                                 (ps:chain gl (get-uniform-location program "uPopNoiseScale"))
                                                                 band
                                                                 (ps:chain gl (get-uniform-location program "uBand"))
                                                                 shrink-steps
                                                                 (ps:chain gl (get-uniform-location program "uShrinkSteps"))
                                                                 exit
                                                                 (ps:chain gl (get-uniform-location program "uExit"))))
                                                          t)))
                                                    (progn (setf failed t) ps:false)))
                                              (progn (setf failed t) ps:false)))
                                        (progn (setf failed t) ps:false))))
                                (progn (setf failed t) ps:false)))
                          (:catch (error)
                            (setf failed t)
                            (setf gl nil)
                            (setf program nil)
                            ps:false)))))
                   (draw (time exit-mode)
                     (when (init)
                       (let* ((rect (ps:chain cover (get-bounding-client-rect)))
                              (size (cover-canvas-size (ps:@ rect width)
                                                       (ps:@ rect height)
                                                       (ps:@ window device-pixel-ratio)
                                                       (ps:@ settings max-dpr)))
                              (width (ps:@ size width))
                              (height (ps:@ size height)))
                         (when (or (/= (ps:@ cover width) width)
                                   (/= (ps:@ cover height) height))
                           (setf (ps:@ cover width) width)
                           (setf (ps:@ cover height) height))
                         (let* ((exit-flag (if exit-mode 1 0))
                                (key (cover-draw-key width height time exit-mode)))
                           (unless (= key last-key)
                             (setf last-key key)
                             (let* ((pitch (cover-pitch width (ps:@ settings cell-count)))
                                    (values (cover-uniform-values settings time exit-mode pitch)))
                               (ps:chain gl (viewport 0 0 width height))
                               (ps:chain gl (clear-color 0 0 0 0))
                               (ps:chain gl (clear (ps:getprop gl "COLOR_BUFFER_BIT")))
                               (ps:chain gl (use-program program))
                               (ps:chain gl (uniform2f (ps:@ locations resolution) width height))
                               (ps:chain gl (uniform1f (ps:@ locations pitch) (ps:@ values pitch)))
                               (ps:chain gl (uniform1f (ps:@ locations progress) (ps:@ values progress)))
                               (ps:chain gl (uniform1f (ps:@ locations exit) (ps:@ values exit)))
                               (ps:chain gl (uniform1f (ps:@ locations steps) (ps:@ values steps)))
                               (ps:chain gl (uniform1f (ps:@ locations group) (ps:@ values group)))
                               (ps:chain gl (uniform1f (ps:@ locations jitter) (ps:@ values jitter)))
                               (ps:chain gl (uniform1f (ps:@ locations blob) (ps:@ values blob)))
                               (ps:chain gl (uniform1f (ps:@ locations noise-scale) (ps:@ values noise-scale)))
                               (ps:chain gl (uniform1f (ps:@ locations band) (ps:@ values band)))
                               (ps:chain gl (uniform1f (ps:@ locations shrink-steps) (ps:@ values shrink-steps)))
                               (ps:chain gl (draw-arrays (ps:getprop gl "TRIANGLES") 0 3))))))))
                   (hide-about ()
                     (ps:chain root class-list
                               (remove "about-ready" "about-pinned" "about-revealed"))
                     (setf (ps:@ cover hidden) t)
                     (setf last-key ""))
                   (deactivate ()
                     (ps:chain root class-list (remove "about-layout"))
                     (hide-about))
                   (sync ()
                     (cond
                       ((ps:@ query matches) (deactivate))
                       (failed (deactivate))
                       (t
                        ;; Keep the document layout stable while the cover is not initialized.
                        (ps:chain root class-list (add "about-layout"))
                        (let* ((rect (ps:chain stage (get-bounding-client-rect)))
                               (height (or (ps:@ window inner-height) 1))
                               (pin (* height (ps:@ settings pin)))
                               (top (ps:@ rect top)))
                          (cond
                            ;; Start the context shortly before the stage enters the viewport.
                            ((> top (* height 1.25)) (hide-about))
                            ((not (init)) (deactivate))
                            (t
                             (ps:chain root class-list (add "about-ready"))
                             (let* ((next (ps:chain document (get-element-by-id "media")))
                                    (next-top (if next
                                                  (ps:@ (ps:chain next (get-bounding-client-rect)) top)
                                                  (ps:getprop |Number| "POSITIVE_INFINITY"))))
                               (cond
                                 ((<= next-top 0.75)
                                  (ps:chain root class-list
                                            (remove "about-pinned" "about-revealed"))
                                  (setf (ps:@ cover hidden) t)
                                  (setf last-key ""))
                                 ((> top pin)
                                  (ps:chain root class-list
                                            (remove "about-pinned" "about-revealed"))
                                  (setf (ps:@ cover hidden) t)
                                  (setf last-key ""))
                                 (t
                                  (ps:chain root class-list (remove "about-revealed"))
                                  (ps:chain root class-list (add "about-pinned"))
                                  (let ((enter-t (cover-enter-progress pin top)))
                                    (if (< enter-t 1)
                                        (progn
                                          (when (ps:@ cover hidden)
                                            (setf (ps:@ cover hidden) ps:false)
                                            (setf last-key ""))
                                          (draw enter-t ps:false))
                                        (let ((exit-dist (* height (ps:@ settings exit))))
                                          (if (> next-top exit-dist)
                                              (progn
                                                (setf (ps:@ cover hidden) t)
                                                (setf last-key ""))
                                              (let ((exit-t (cover-exit-progress exit-dist next-top)))
                                                (when (ps:@ cover hidden)
                                                  (setf (ps:@ cover hidden) ps:false)
                                                  (setf last-key ""))
                                                (draw exit-t t))))))))))))))))
                (ps:chain window (add-event-listener "scroll" sync))
                (ps:chain window (add-event-listener "resize" sync))
                (if (= (ps:typeof (ps:@ query add-event-listener)) "function")
                    (ps:chain query (add-event-listener "change" sync))
                    (when (= (ps:typeof (ps:@ query add-listener)) "function")
                      (ps:chain query (add-listener sync))))
                (sync)))))))))

(setup-about-cover)
