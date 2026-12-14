sbcl := 'sbcl --load ~/quicklisp/setup.lisp --eval "(ql:quickload :parenscript :silent t)"'

run port="8080":
    PORT={{port}} {{sbcl}} --script src/main.lisp

build:
    {{sbcl}} --script release.lisp

test:
    {{sbcl}} --script tests/build.lisp
    node tests/properties.js
    node tests/smoke.js
