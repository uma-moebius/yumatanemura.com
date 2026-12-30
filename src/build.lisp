(in-package #:yumatanemura-com.build)

(defparameter *source-directory*
  (merge-pathnames "src/" (asdf:system-source-directory :yumatanemura-com)))

(defparameter *model-sources*
  '("math.lisp" "settings.lisp" "stages.lisp" "shaders.lisp"
    "scene.lisp" "halftone.lisp"))

(defparameter *boot-model-sources* '("cover-model.lisp" "wall-layout.lisp"))

(defparameter *sources*
  (append *model-sources* '("gpu.lisp" "pipeline.lisp" "app.lisp")))

(defparameter *boot-sources*
  (append '("boot.lisp" "boot-nav.lisp") *boot-model-sources*
          '("boot-about.lisp" "boot-media.lisp" "boot-wall.lisp"
            "boot-hello.lisp" "boot-wheel.lisp")))

(defun bundle-source (&optional (sources *sources*))
  ;; Keep generated variable names stable across repeated builds and requests.
  (let ((parenscript:*ps-gensym-counter* 0)
        (*package* (find-package '#:yumatanemura-com.build))
        (first t))
    (with-output-to-string (out)
      (dolist (name sources)
        (unless first
          (terpri out))
        (setf first nil)
        (write-string (parenscript:ps-compile-file
                       (merge-pathnames name *source-directory*))
                      out)))))
