(in-package #:yumatanemura-com.build)

(ps:defpsmacro cover-settings-form ()
  '(ps:create
    pin 0.6
    exit 0.45
    hello-start 0.74
    wipe 0.6
    band 0.26
    shrink-steps 5
    jitter 0.07
    blob 0.12
    max-dpr 2
    cell-count 128
    grid-angle 45
    pop-steps 20
    pop-group 2
    pop-noise-scale 0.06))

(ps:defpsmacro cover-uniform-locations (gl program)
  (cover-uniform-locations-form gl program))

(ps:defpsmacro cover-uniform-values-object ()
  (cover-uniform-values-form))

(ps:defpsmacro cover-uniform-setters (gl locations values)
  (cover-uniform-setters-form gl locations values))
