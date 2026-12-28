(defun setup-wheel-scroll ()
  (when (and (not (= (ps:typeof window) "undefined"))
             (not (= (ps:typeof document) "undefined"))
             (= (ps:typeof (ps:@ window add-event-listener)) "function")
             (= (ps:typeof (ps:@ window match-media)) "function")
             (= (ps:typeof (ps:@ window request-animation-frame)) "function"))
    (let ((query (ps:chain window
                           (match-media "(prefers-reduced-motion: reduce)"))))
      (when (and query (= (ps:typeof (ps:@ query matches)) "boolean"))
        (let ((tau 0.12)
              (line-px 32)
              (target 0)
              (current 0)
              (frame 0)
              (last-time 0))
          (labels
              ((max-scroll ()
                 (max 0 (- (ps:@ document document-element scroll-height)
                           (or (ps:@ window inner-height) 1))))
               (write (y)
                 (ps:try
                   (ps:chain window
                             (scroll-to
                              (ps:create top y
                                         left (or (ps:@ window scroll-x) 0)
                                         behavior "instant")))
                   (:catch (error)
                     (ps:chain window (scroll-to 0 y)))))
               (stop ()
                 (unless (= frame 0)
                   (ps:chain window (cancel-animation-frame frame))
                   (setf frame 0)
                   (setf (ps:@ document document-element style scroll-behavior) "")))
               (cancel ()
                 (stop)
                 (setf current (or (ps:@ window scroll-y) 0))
                 (setf target current))
               (tick (now)
                 (setf frame 0)
                 (let ((dt (min 0.05 (max 0.008 (/ (- now last-time) 1000)))))
                   (setf last-time now)
                   (setf target (min target (max-scroll)))
                   (let ((k (- 1 (ps:chain |Math| (exp (- (/ dt tau)))))))
                     (setf current (+ current (* (- target current) k)))
                     (when (< (ps:chain |Math| (abs (- target current))) 0.35)
                       (setf current target))
                     (write current)
                     (if (/= current target)
                         (setf frame (ps:chain window (request-animation-frame tick)))
                         (setf (ps:@ document document-element style scroll-behavior) "")))))
               (start ()
                 (unless frame
                   (setf (ps:@ document document-element style scroll-behavior) "auto")
                   (setf last-time (ps:chain performance (now)))
                   (setf frame (ps:chain window (request-animation-frame tick))))))
            (ps:chain window
                      (add-event-listener
                       "wheel"
                       (lambda (event)
                         (unless (or (ps:@ query matches) (ps:@ event ctrl-key))
                           (let ((dy (ps:@ event delta-y))
                                 (dx (ps:@ event delta-x)))
                             (when (and dy
                                        (> (ps:chain |Math| (abs dy))
                                           (ps:chain |Math| (abs dx))))
                               (ps:chain event (prevent-default))
                               (let ((unit (cond
                                             ((= (ps:@ event delta-mode) 1) line-px)
                                             ((= (ps:@ event delta-mode) 2)
                                              (or (ps:@ window inner-height) 1))
                                             (t 1))))
                                 (unless frame
                                   (setf current (or (ps:@ window scroll-y) 0))
                                   (setf target current))
                                 (setf target
                                       (max 0 (min (max-scroll)
                                                   (+ target (* dy unit)))))
                                 (start))))))
                       (ps:create passive ps:false)))
            (ps:chain window
                      (add-event-listener "keydown" cancel (ps:create passive t)))
            (ps:chain window
                      (add-event-listener "pointerdown" cancel
                                          (ps:create passive t capture t)))
            (ps:chain window
                      (add-event-listener "touchstart" cancel
                                          (ps:create passive t capture t)))
            (ps:chain window (add-event-listener "resize" cancel))
            (if (= (ps:typeof (ps:@ query add-event-listener)) "function")
                (ps:chain query (add-event-listener "change" cancel))
                (when (= (ps:typeof (ps:@ query add-listener)) "function")
                  (ps:chain query (add-listener cancel))))))))))

(setup-wheel-scroll)
