(require :asdf)

(unless (find-package :ql)
  (let ((setup (merge-pathnames "quicklisp/setup.lisp" (user-homedir-pathname))))
    (unless (probe-file setup)
      (error "Quicklisp not found at ~a" setup))
    (load setup)))

(ql:quickload :parenscript :silent t)

(defparameter *source-directory* (merge-pathnames "src/" *load-truename*))

(defparameter *model-sources*
  '("math.lisp" "settings.lisp" "stages.lisp" "shaders.lisp"
    "scene.lisp" "halftone.lisp"))

(defparameter *sources*
  (append *model-sources* '("gpu.lisp" "pipeline.lisp" "app.lisp")))

(defun bundle-source (&optional (sources *sources*))
  ;; Keep generated variable names stable across repeated builds and requests.
  (let ((parenscript:*ps-gensym-counter* 0))
    (with-output-to-string (out)
      (dolist (name sources)
        (write-string (parenscript:ps-compile-file
                       (merge-pathnames name *source-directory*))
                      out)
        (terpri out)))))
