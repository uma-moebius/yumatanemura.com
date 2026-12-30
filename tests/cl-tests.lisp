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

(defun cover-uniform-table ()
  (symbol-value (build-symbol "*COVER-UNIFORMS*")))

(defun collect-strings (form)
  (cond
    ((stringp form) (list form))
    ((consp form) (loop for item in form append (collect-strings item)))
    (t nil)))

(defun form-pairs (form)
  (loop for tail on (rest form) by #'cddr
        collect (cons (first tail) (second tail))))

(defun count-substring (needle haystack)
  (loop with start = 0
        for position = (search needle haystack :start2 start)
        while position
        count 1
        do (setf start (+ position (length needle)))))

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
                  "(radius-curve-source \"0.71\" \"extra\")"
                  "(cover-uniforms-glsl \"extra\")"))))

(let* ((uniforms (cover-uniform-table))
       (names (mapcar (lambda (uniform) (getf uniform :name)) uniforms))
       (keys (mapcar (lambda (uniform) (getf uniform :key)) uniforms)))
  (check "cover uniform table has unique names, keys, and valid types"
         (and (= (length uniforms) 11)
              (= (length names)
                 (length (remove-duplicates names :test #'string=)))
              (= (length keys)
                 (length (remove-duplicates keys :test #'eq)))
              (every (lambda (uniform)
                       (let ((type (getf uniform :type))
                             (values (getf uniform :values)))
                         (and (member type '(:float :vec2))
                              (stringp (getf uniform :name))
                              (symbolp (getf uniform :key))
                              (= (length values)
                                 (ecase type
                                   (:float 1)
                                   (:vec2 2))))))
                     uniforms)))

  (let* ((declarations
           (funcall (build-function "COVER-UNIFORM-DECLARATIONS")))
         (expected
           (format nil "~{~a~^~%~}"
                   (loop for uniform in uniforms
                         for type = (ecase (getf uniform :type)
                                      (:float "float")
                                      (:vec2 "vec2"))
                         collect (format nil "uniform ~a ~a;"
                                         type (getf uniform :name))))))
    (check "cover uniform GLSL declarations match table"
           (string= expected declarations))
    (check "glsl helper accepts cover uniform declarations form"
           (string= declarations
                    (yumatanemura-com.build:glsl-part-source
                     (list (build-symbol "COVER-UNIFORMS-GLSL"))))))

  (let* ((locations-form
           (funcall (build-function "COVER-UNIFORM-LOCATIONS-FORM")
                    'gl 'program))
         (pairs (form-pairs locations-form))
         (location-names
           (mapcar (lambda (pair)
                     (let ((strings (collect-strings (cdr pair))))
                       (and (= (length strings) 1) (first strings))))
                   pairs)))
    (check "cover uniform locations form uses table keys and names"
           (and (eq (first locations-form) 'parenscript:create)
                (= (length pairs) (length uniforms))
                (equal (mapcar #'car pairs) keys)
                (equal location-names names))))

  (let* ((values-form
           (funcall (build-function "COVER-UNIFORM-VALUES-FORM")))
         (pairs (form-pairs values-form))
         (expected-values
           (loop for uniform in uniforms
                 for values = (getf uniform :values)
                 collect (if (eq (getf uniform :type) :vec2)
                             `(array ,@values)
                             (first values)))))
    (check "cover uniform values form uses table keys and value sources"
           (and (eq (first values-form) 'parenscript:create)
                (= (length pairs) (length uniforms))
                (equal (mapcar #'car pairs) keys)
                (equal (mapcar #'cdr pairs) expected-values))))

  (let* ((setters-form
           (funcall (build-function "COVER-UNIFORM-SETTERS-FORM")
                    'gl 'locations 'values))
         (setters (rest setters-form)))
    (check "cover uniform setters form uses table types and value fields"
           (and (eq (first setters-form) 'progn)
                (= (length setters) (length uniforms))
                (every (lambda (uniform setter)
                         (let* ((key (getf uniform :key))
                                (call (third setter))
                                (method (first call))
                                (location-ref (second call))
                                (value-args (cddr call)))
                           (and (eq (first setter) 'parenscript:chain)
                                (eq (second setter) 'gl)
                                (ecase (getf uniform :type)
                                  (:float
                                   (and (eq method
                                            (build-symbol "UNIFORM1F"))
                                        (equal location-ref
                                               `(parenscript:@ locations ,key))
                                        (equal value-args
                                               `((parenscript:@ values ,key)))))
                                  (:vec2
                                   (and (eq method
                                            (build-symbol "UNIFORM2F"))
                                        (equal location-ref
                                               `(parenscript:@ locations ,key))
                                        (equal value-args
                                               `((parenscript:@ values ,key 0)
                                                 (parenscript:@ values ,key 1)))))))))
                       uniforms setters))))

  (let* ((values-js
           (compile-ps-string
            "(defun probe-values (settings progress exit-mode pitch width height) (cover-uniform-values-object))"))
         (locations-js
           (compile-ps-string "(cover-uniform-locations gl program)"))
         (setters-js
           (compile-ps-string "(cover-uniform-setters gl locations values)")))
    (check "cover uniform macros compile through ParenScript"
           (and (search "resolution : [width, height]" values-js)
                (search "noiseScale : settings.popNoiseScale" values-js)
                (= 11 (count-substring "gl.getUniformLocation(program," locations-js))
                (every (lambda (name)
                         (search (format nil "'~a'" name) locations-js))
                       names)
                (= 1 (count-substring "gl.uniform2f(" setters-js))
                (= 10 (count-substring "gl.uniform1f(" setters-js))
                (not (search "coverUniformSetters" setters-js)))))

  (let* ((model-text (read-file-string (source-path "cover-model.lisp")))
         (about-text (read-file-string (source-path "boot-about.lisp"))))
    (check "cover model has no hard-coded uniform declarations"
           (and (not (search "uniform " model-text))
                (every (lambda (name) (search name model-text)) names)))
    (check "boot-about has no hard-coded cover uniform names or setters"
           (and (every (lambda (name) (not (search name about-text))) names)
                (not (search "uniform1f" about-text))
                (not (search "uniform2f" about-text))
                (not (search "get-uniform-location" about-text))))))

(let ((texts
       (mapcar #'read-file-string
               (list (merge-pathnames "yumatanemura-com.asd" *root*)
                     (merge-pathnames "build.lisp" *root*)
                     (source-path "build-package.lisp")
                     (source-path "cover-uniforms.lisp")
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
