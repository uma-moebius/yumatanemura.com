sbcl := 'nix shell --impure --expr "let pkgs = import (builtins.getFlake \"nixpkgs\") {}; in pkgs.sbcl.withPackages (ps: [ ps.parenscript ])" --command sbcl'

run port="8080":
    PORT={{port}} {{sbcl}} --script src/main.lisp

build:
    {{sbcl}} --script release.lisp

test:
    {{sbcl}} --script tests/build.lisp
    node tests/properties.js
    node tests/smoke.js
