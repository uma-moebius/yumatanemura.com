(require :asdf)

(load (merge-pathnames "../build.lisp" *load-truename*))

(defparameter *root* (merge-pathnames "../" *load-truename*))
(defparameter *build-package* (find-package :yumatanemura-com.build))
(defparameter *passed* 0)
(defparameter *failed* 0)

(defun read-file-string (path)
  (with-open-file (in path :direction :input :external-format :utf-8)
    (with-output-to-string (out)
      (loop for ch = (read-char in nil nil)
            while ch do (write-char ch out)))))

(defun check (name condition)
  (if condition
      (progn
        (incf *passed*)
        (format t "ok - ~a~%" name))
      (progn
        (incf *failed*)
        (format t "FAIL - ~a~%" name))))

(defun check-equal (name expected actual)
  (check name (equal expected actual))
  (unless (equal expected actual)
    (format t "  expected: ~s~%  actual:   ~s~%" expected actual)))

(defun compile-ps-string (string)
  (let ((*package* *build-package*))
    (parenscript:ps-compile-stream (make-string-input-stream string))))

(defun build-symbol (name)
  (find-symbol name :yumatanemura-com.build))

(defun source-path (name)
  (merge-pathnames name yumatanemura-com.build:*source-directory*))

(defun build-function (name)
  (symbol-function (build-symbol name)))

(defparameter *model-sources*
  '("math.lisp" "settings.lisp" "stages.lisp" "shaders.lisp"
    "scene.lisp" "halftone.lisp"))
(defparameter *boot-model-sources* '("cover-model.lisp" "wall-layout.lisp"))
(defparameter *sources*
  '("math.lisp" "settings.lisp" "stages.lisp" "shaders.lisp"
    "scene.lisp" "halftone.lisp" "gpu.lisp" "pipeline.lisp" "app.lisp"))
(defparameter *boot-sources*
  '("boot.lisp" "boot-nav.lisp" "cover-model.lisp" "wall-layout.lisp"
    "boot-about.lisp" "boot-media.lisp" "boot-wall.lisp"
    "boot-hello.lisp" "boot-wheel.lisp"))

(check "ASDF system yumatanemura-com is defined"
       (not (null (asdf:find-system :yumatanemura-com nil))))

(check "ASDF system depends on parenscript"
       (let ((system (asdf:find-system :yumatanemura-com)))
         (not (null (member "parenscript"
                            (asdf:system-depends-on system)
                            :test #'string-equal)))))

(check "build package exports public API"
       (every (lambda (name)
                (multiple-value-bind (symbol status)
                    (find-symbol name :yumatanemura-com.build)
                  (and symbol (eq status :external))))
              '("BUNDLE-SOURCE" "*SOURCES*" "*BOOT-SOURCES*"
                "*MODEL-SOURCES*" "*BOOT-MODEL-SOURCES*"
                "*SOURCE-DIRECTORY*")))

(check-equal "Quicklisp dist is pinned" "2026-11-29"
             (ql-dist:version (ql-dist:find-dist "quicklisp")))

(check-equal "ParenScript release is pinned" "parenscript-20250622-git"
             (ql-dist:prefix
              (ql-dist:release (ql-dist:find-system "parenscript"))))

(check-equal "model source manifest" *model-sources*
             yumatanemura-com.build:*model-sources*)

(check-equal "boot model source manifest" *boot-model-sources*
             yumatanemura-com.build:*boot-model-sources*)

(check "sources manifest is model sources plus app sources"
       (and (equal yumatanemura-com.build:*sources* *sources*)
            (equal yumatanemura-com.build:*sources*
                   (append yumatanemura-com.build:*model-sources*
                           '("gpu.lisp" "pipeline.lisp" "app.lisp")))))

(check "boot sources manifest is boot plus boot model sources"
       (and (equal yumatanemura-com.build:*boot-sources* *boot-sources*)
            (equal yumatanemura-com.build:*boot-sources*
                   (append '("boot.lisp" "boot-nav.lisp")
                           yumatanemura-com.build:*boot-model-sources*
                           '("boot-about.lisp" "boot-media.lisp" "boot-wall.lisp"
                             "boot-hello.lisp" "boot-wheel.lisp")))))

(check "source manifests have no duplicates"
       (every (lambda (manifest)
                (= (length manifest)
                   (length (remove-duplicates manifest :test #'string=))))
              (list yumatanemura-com.build:*model-sources*
                    yumatanemura-com.build:*boot-model-sources*
                    yumatanemura-com.build:*sources*
                    yumatanemura-com.build:*boot-sources*)))

(check "all manifest source files exist"
       (every (lambda (name)
                (and (probe-file (source-path name)) t))
              (remove-duplicates
               (append yumatanemura-com.build:*sources*
                       yumatanemura-com.build:*boot-sources*)
               :test #'string=)))

(check "scene bundle is deterministic and resets gensym counter"
       (let ((parenscript:*ps-gensym-counter* 41))
         (let ((first (yumatanemura-com.build:bundle-source
                       yumatanemura-com.build:*sources*)))
           (setf parenscript:*ps-gensym-counter* 997)
           (string= first
                    (yumatanemura-com.build:bundle-source
                     yumatanemura-com.build:*sources*)))))

(check "boot bundle is deterministic"
       (string= (yumatanemura-com.build:bundle-source
                 yumatanemura-com.build:*boot-sources*)
                (yumatanemura-com.build:bundle-source
                 yumatanemura-com.build:*boot-sources*)))

(let ((scene (read-file-string (merge-pathnames "public/scene.js" *root*)))
      (boot (read-file-string (merge-pathnames "public/boot.js" *root*)))
      (scene-bundle (yumatanemura-com.build:bundle-source
                     yumatanemura-com.build:*sources*))
      (boot-bundle (yumatanemura-com.build:bundle-source
                    yumatanemura-com.build:*boot-sources*)))
  (check "public/scene.js matches current sources" (string= scene scene-bundle))
  (check "public/boot.js matches current sources" (string= boot boot-bundle))
  (check "scene bundle has no unresolved cover-settings-form macro"
         (and (not (search "coverSettingsForm" scene-bundle))
              (not (search "cover-settings-form" scene-bundle))))
  (check "boot bundle has no unresolved cover-settings-form macro"
         (and (not (search "coverSettingsForm" boot-bundle))
              (not (search "cover-settings-form" boot-bundle))))
  (check "public bundles have no coverSettingsForm( or glsl("
         (every (lambda (bundle)
                  (and (not (search "coverSettingsForm(" bundle))
                       (not (search "glsl(" bundle))))
                (list scene boot))))

(let ((settings-js (compile-ps-string "(cover-settings-form)")))
  (check-equal
   "cover-settings-form expands to expected settings object"
   "{ pin : 0.6,
  exit : 0.45,
  helloStart : 0.74,
  wipe : 0.6,
  band : 0.26,
  shrinkSteps : 5,
  jitter : 0.07,
  blob : 0.12,
  maxDpr : 2,
  cellCount : 128,
  gridAngle : 45,
  popSteps : 20,
  popGroup : 2,
  popNoiseScale : 0.06
};
"
   settings-js)
  (check "cover-settings-form compiled JS has no unresolved macro name"
         (and (not (search "coverSettingsForm" settings-js))
              (not (search "cover-settings-form" settings-js)))))

(let* ((*package* *build-package*)
       (parts (mapcar #'read-from-string
                      '("\"head\""
                        "*pop-hash-source*"
                        "*pop-noise-source*"
                        "(radius-curve-source \"0.71\")"
                        "\"tail\"")))
       (radius-fn (symbol-function (build-symbol "RADIUS-CURVE-SOURCE")))
       (expected (concatenate 'string
                              "head"
                              (symbol-value (second parts))
                              (symbol-value (third parts))
                              (funcall radius-fn "0.71")
                              "tail")))
  (check "glsl helper concatenates strings, snippets, and radius curve"
         (string= expected
                  (apply #'concatenate 'string
                         (mapcar #'yumatanemura-com.build:glsl-part-source
                                 parts))))
  (check "glsl macro compiles to a single concatenated GLSL literal"
         (let ((js (compile-ps-string
                    "(glsl \"head\" *pop-hash-source* (radius-curve-source \"0.71\"))")))
           (and (search "float popHash" js)
                (search "float radiusCurve" js)
                (search "0.71" js)
                (not (search "glsl(" js))))))

(let ((*package* *build-package*))
  (check "glsl helper signals clear error for unsupported parts"
         (every (lambda (text)
                  (handler-case
                      (progn
                        (yumatanemura-com.build:glsl-part-source
                         (read-from-string text))
                        nil)
                    (error (condition)
                      (not (null (search "Unsupported GLSL part"
                                         (princ-to-string condition)))))))
                '("42"
                  "*unknown-snippet*"
                  "(eval \"x\")"
                  "(radius-curve-source 0.71)"
                  "(radius-curve-source \"0.71\" \"extra\")"))))

(let ((texts
       (mapcar #'read-file-string
               (list (merge-pathnames "yumatanemura-com.asd" *root*)
                     (merge-pathnames "build.lisp" *root*)
                     (source-path "build-package.lisp")
                     (source-path "shader-parts.lisp")
                     (source-path "build-macros.lisp")
                     (source-path "build.lisp")))))
  (check "build pipeline has no load-source-macros or read+eval"
         (every (lambda (text)
                  (and (not (search "load-source-macros" text))
                       (not (search "(read " text))
                       (not (search "(eval " text))))
                texts)))

(check "settings source has no compile-time cover-settings-form macro"
       (let ((text (read-file-string (source-path "settings.lisp"))))
         (and (not (search "cover-settings-form" text))
              (not (search "(defmacro" text)))))

(format t "~%CL tests: ~d passed, ~d failed~%" *passed* *failed*)
(unless (zerop *failed*)
  (sb-ext:exit :code 1))
