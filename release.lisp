(require :asdf)
(require :parenscript)

(load (merge-pathnames "build.lisp" *load-truename*))

(defparameter *root* (merge-pathnames "" *load-truename*))

(with-open-file (out (merge-pathnames "public/scene.js" *root*)
                     :direction :output
                     :if-exists :supersede
                     :if-does-not-exist :create)
  (write-string (bundle-source *sources*) out)
  (terpri out))
