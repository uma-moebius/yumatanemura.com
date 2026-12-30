(require :asdf)

(load (merge-pathnames "../build.lisp" *load-truename*))

(defun write-bundle (name sources)
  (with-open-file (out (merge-pathnames name *load-truename*)
                       :direction :output
                       :if-exists :supersede)
    (write-string (yumatanemura-com.build:bundle-source sources) out)))

(write-bundle "bundle.js" yumatanemura-com.build:*model-sources*)
(write-bundle "app-bundle.js" yumatanemura-com.build:*sources*)
(write-bundle "boot-bundle.js" yumatanemura-com.build:*boot-model-sources*)
