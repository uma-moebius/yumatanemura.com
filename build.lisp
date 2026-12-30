(require :asdf)

(unless (find-package :ql)
  (let ((setup (merge-pathnames "quicklisp/setup.lisp" (user-homedir-pathname))))
    (unless (probe-file setup)
      (error "Quicklisp not found at ~a" setup))
    (load setup)))

(asdf:load-asd (merge-pathnames "yumatanemura-com.asd" *load-truename*))

(unless (asdf:find-system :parenscript nil)
  (ql:quickload :parenscript :silent t))

(asdf:load-system :yumatanemura-com)
