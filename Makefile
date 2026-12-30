SBCL ?= sbcl
PORT ?= 8080

.PHONY: build test run

build:
	$(SBCL) --script release.lisp

test: build
	$(SBCL) --script tests/build.lisp
	@if command -v node >/dev/null 2>&1; then \
		node tests/properties.js && \
		node tests/wall-layout.js && \
		node tests/smoke.js && \
		node tests/fallback.js && \
		node tests/boot.js && \
		node tests/cover.js && \
		node tests/hello.js && \
		node tests/media-wheel.js && \
		node tests/reduced-motion.js; \
	else \
		echo "node not found: JS tests skipped"; \
	fi

run:
	PORT=$(PORT) $(SBCL) --script src/main.lisp
