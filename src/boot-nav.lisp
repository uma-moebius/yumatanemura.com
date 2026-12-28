(defparameter *nav-items*
  (ps:chain document (query-selector-all "[data-page]")))
(defparameter *about*
  (ps:chain document (get-element-by-id "about")))
(defparameter *about-stage*
  (ps:chain document (get-element-by-id "about-stage")))
(defparameter *about-target*
  (or *about-stage* *about*))

(defun mark-page (page)
  (dolist (item *nav-items*)
    (let ((current (= (ps:@ item dataset page) page)))
      (ps:chain item class-list (toggle "index__item--current" current))
      (ps:chain item class-list (toggle "index__item--next" (not current))))))

(when (and *about-target*
           (= (ps:typeof |IntersectionObserver|) "function"))
  (let ((observer
         (ps:new (|IntersectionObserver|
                  (lambda (entries)
                    (mark-page (if (ps:@ (aref entries 0) is-intersecting)
                                   "about"
                                   "home")))
                  (ps:create root-margin "-50% 0px -50% 0px")))))
    (ps:chain observer (observe *about-target*))))
