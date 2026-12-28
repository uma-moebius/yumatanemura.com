(defun make-settings ()
  (ps:create
   scene (ps:create
          divisions 5
          light (array 0.45 0.75 0.5)
          ambient 0.45
          diffuse 0.55
          fov 0.7853981633974483
          base-distance 5.0
          camera-spread 0.15
          solid-below 0.03
          rotation (ps:create base-yaw 0.46
                              base-tilt 0.30
                              base-roll 0.04
                              spin 0.05)
          morph (ps:create lines-start 0.03
                           lines-end 0.22
                           spread-start 0.15
                           spread-end 0.70
                           shrink 0.07
                           push 1.8
                           drift 0.45)
          shatter (ps:create jitter 0.8
                             spin 0.6
                             spin-range 1.0
                             twist-range 3.141592653589793)
          erosion (ps:create start 0.18
                             end 0.82
                             duration 0.50
                             jitter 0.60
                             release 0.20
                             shrink 0.40
                             spin 1.2))
   post (ps:create
         cell-count 128
         grid-angle 45
         blur-radius 0.35
         black 0
         white 1
         ragged 0
         dust 0
         dropout 0
         pop-jitter 0.35
         pop-reach 0.95
         pop-steps 20
         pop-group 2
         pop-blob 0.3
         pop-noise-scale 0.06
         paper (array 1 1 1)
         ink (array 0.07 0.07 0.09))))

;; Compile-time form keeps the cover values out of the scene bundle output.
(defmacro cover-settings-form ()
  `(ps:create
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
