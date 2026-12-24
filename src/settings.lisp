(defun make-settings ()
  (ps:create
   scene (ps:create
          divisions 5
          light (array 0.45 0.75 0.5)
          ambient 0.45
          diffuse 0.55
          fov 0.7853981633974483
          base-distance 5.0
          camera-spread 0.95
          solid-below 0.03
          rotation (ps:create base-yaw 0.46
                              base-tilt 0.30
                              base-roll 0.04
                              sway-yaw 0.035
                              sway-tilt 0.015
                              sway-period 12)
          morph (ps:create lines-start 0.03
                           lines-end 0.22
                           spread-start 0.15
                           spread-end 0.8
                           shrink 0.07
                           push 2.2
                           drift 0.5)
          shatter (ps:create jitter 0.8
                             spin 0.6
                             spin-range 1.0
                             twist-range 3.141592653589793))
   post (ps:create
         cell-count 128
         grid-angle 45
         blur-radius 0.35
         black 0
         white 1
         ragged 1.5
         dust 0.0025
         dropout 0.03
         frost (ps:create aperture 1.05
                         softness 0.06
                         feather 0.7
                         blur 6.0
                         blur-grow 0.0
                         sheet-density 0.8)
         paper (array 1 1 1)
         ink (array 0.07 0.07 0.09))))
