(require :asdf)
(require :parenscript)

(defparameter *source-directory* (merge-pathnames "src/" *load-truename*))

(defparameter *model-sources*
  '("math.lisp" "settings.lisp" "stages.lisp" "shaders.lisp"
    "scene.lisp" "halftone.lisp"))

(defparameter *sources*
  (append *model-sources* '("gpu.lisp" "pipeline.lisp" "app.lisp")))

(defun bundle-source (&optional (sources *sources*))
  (with-output-to-string (out)
    (dolist (name sources)
      (write-string (parenscript:ps-compile-file
                     (merge-pathnames name *source-directory*))
                    out)
      (terpri out))))
