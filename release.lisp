(require :asdf)

(load (merge-pathnames "build.lisp" *load-truename*))

(defparameter *root* (merge-pathnames "" *load-truename*))

(defun write-public (name sources)
  (with-open-file (out (merge-pathnames (concatenate 'string "public/" name) *root*)
                       :direction :output
                       :if-exists :supersede
                       :if-does-not-exist :create)
    (write-string (yumatanemura-com.build:bundle-source sources) out)))

(write-public "scene.js" yumatanemura-com.build:*sources*)
(write-public "boot.js" yumatanemura-com.build:*boot-sources*)
