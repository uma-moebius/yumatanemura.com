(defun setup-media ()
  (when (and (not (= (ps:typeof window) "undefined"))
             (not (= (ps:typeof document) "undefined"))
             (= (ps:typeof (ps:@ window match-media)) "function")
             (= (ps:typeof (ps:@ window add-event-listener)) "function"))
    (let* ((root (ps:@ document document-element))
           (media (ps:chain document (get-element-by-id "media")))
           (text (ps:chain document (get-element-by-id "media-look-text")))
           (cursor (ps:chain document (get-element-by-id "media-look-cursor"))))
      (when (and root
                 (ps:@ root class-list)
                 media
                 text
                 cursor
                 (= (ps:typeof (ps:@ media get-bounding-client-rect)) "function"))
        (let ((query (ps:chain window
                               (match-media "(prefers-reduced-motion: reduce)"))))
          (when (and query (= (ps:typeof (ps:@ query matches)) "boolean"))
            (let ((word "Look.")
                  (lead 130)
                  (interval 60)
                  (blink 500)
                  (active ps:false)
                  (run 0)
                  (timers (array))
                  (cursor-timer 0))
              (labels
                  ((clear-timers ()
                     (dolist (id timers)
                       (ps:chain window (clear-timeout id)))
                     (setf timers (array)))
                   (paint (count)
                     (setf (ps:@ text text-content)
                           (ps:chain word (slice 0 count)))
                     (ps:chain cursor class-list (add "is-typing"))
                     (ps:chain window (clear-timeout cursor-timer))
                     (setf cursor-timer
                           (ps:chain window
                                     (set-timeout
                                      (lambda ()
                                        (ps:chain cursor class-list
                                                  (remove "is-typing")))
                                      blink))))
                   (stop ()
                     (incf run)
                     (clear-timers)
                     (ps:chain window (clear-timeout cursor-timer))
                     (ps:chain cursor class-list (remove "is-typing")))
                   (reset ()
                     (stop)
                     (setf (ps:@ text text-content) ""))
                   (show-static ()
                     (stop)
                     (setf (ps:@ text text-content) word))
                   (start-typing ()
                     (stop)
                     (incf run)
                     (let ((id run))
                       (paint 0)
                       (labels
                           ((schedule (i)
                              (ps:chain
                               timers
                               (push
                                (ps:chain
                                 window
                                 (set-timeout
                                  (lambda ()
                                    (when (= id run)
                                      (paint i)))
                                  (+ lead (* (- i 1) interval))))))))
                         (dotimes (index (ps:@ word length))
                           (schedule (+ index 1))))))
                   (sync ()
                     (if (ps:@ query matches)
                         (progn
                           (when active
                             (setf active ps:false)
                             (ps:chain root class-list (remove "media-active")))
                           (show-static))
                         (let ((media-active
                                (<= (ps:@ (ps:chain media (get-bounding-client-rect))
                                          top)
                                    0.75)))
                           (unless (= media-active active)
                             (setf active media-active)
                             (ps:chain root class-list (toggle "media-active" active))
                             (if active
                                 (start-typing)
                                 (reset)))))))
                (ps:chain window
                          (add-event-listener "scroll" sync (ps:create passive t)))
                (ps:chain window (add-event-listener "resize" sync))
                (if (= (ps:typeof (ps:@ query add-event-listener)) "function")
                    (ps:chain query (add-event-listener "change" sync))
                    (when (= (ps:typeof (ps:@ query add-listener)) "function")
                      (ps:chain query (add-listener sync))))
                (ps:chain root class-list (add "media-ready"))
                (if (ps:@ query matches)
                    (show-static)
                    (progn
                      (reset)
                      (sync)))))))))))

(setup-media)
