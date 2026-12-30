(asdf:defsystem #:yumatanemura-com
  :description "Build tooling for yumatanemura.com"
  :depends-on (#:parenscript)
  :serial t
  :components ((:module "src"
                :serial t
                :components ((:file "build-package")
                             (:file "shader-parts")
                             (:file "build-macros")
                             (:file "build")))))
