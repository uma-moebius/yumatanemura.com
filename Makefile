SBCL ?= sbcl
PORT ?= 8080

.PHONY: build test run upload-media deploy

build:
	$(SBCL) --script release.lisp

test: build
	$(SBCL) --script tests/build.lisp
	$(SBCL) --script tests/cl-tests.lisp
	@if command -v node >/dev/null 2>&1; then \
		node tests/properties.js && \
		node tests/wall-layout.js && \
		node tests/smoke.js && \
		node tests/fallback.js && \
		node tests/boot.js && \
		node tests/cover.js && \
		node tests/hello.js && \
		node tests/media-wheel.js && \
		node tests/reduced-motion.js && \
		node tests/offscreen.js && \
		node tests/browser.js; \
	else \
		echo "node not found: JS and browser tests cannot run" >&2; \
		exit 1; \
	fi

run:
	PORT=$(PORT) $(SBCL) --script src/main.lisp

upload-media:
	./scripts/upload-media.sh $(FILES)

deploy: test
	npx wrangler deploy
