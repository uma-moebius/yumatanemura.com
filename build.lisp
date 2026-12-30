(require :asdf)

(unless (find-package :ql)
  (let ((setup (merge-pathnames "quicklisp/setup.lisp" (user-homedir-pathname))))
    (unless (probe-file setup)
      (error "Quicklisp not found at ~a" setup))
    (load setup)))

(ql:quickload :parenscript :silent t)

(defparameter *source-directory* (merge-pathnames "src/" *load-truename*))

(load (merge-pathnames "shader-parts.lisp" *source-directory*))

(defun load-source-macros (name &rest names)
  (with-open-file (in (merge-pathnames name *source-directory*))
    (loop for form = (read in nil in)
          until (eq form in)
          when (and (consp form)
                    (eq (first form) 'defmacro)
                    (or (null names) (member (second form) names)))
            do (eval `(ps:defpsmacro ,(second form) ,(third form) ,@(cdddr form))))))

(load-source-macros "settings.lisp" 'cover-settings-form)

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
        (first t))
    (with-output-to-string (out)
      (dolist (name sources)
        (unless first
          (terpri out))
        (setf first nil)
        (write-string (parenscript:ps-compile-file
                       (merge-pathnames name *source-directory*))
                      out)))))
