(defun halftone-passes (settings)
  (let* ((post (ps:@ settings post))
         (erosion (ps:@ (ps:@ settings scene) erosion))
         (angle (* (ps:@ post grid-angle) (/ 3.141592653589793 180))))
    (array
     (ps:create fragment *tone-fragment-source*
                stage (ratio-stage 1)
                mipmaps nil
                uniforms (ps:create "uDirection" (array 1 0)
                                    "uLevels" 1
                                    "uBlurRadius" (ps:@ post blur-radius)
                                    "uBlack" (ps:@ post black)
                                    "uWhite" (ps:@ post white)))
     (ps:create fragment *tone-fragment-source*
                stage (ratio-stage 1)
                mipmaps nil
                uniforms (ps:create "uDirection" (array 0 1)
                                    "uLevels" 0
                                    "uBlurRadius" (ps:@ post blur-radius)))
     (ps:create fragment *cell-fragment-source*
                stage (grid-stage angle)
                mipmaps nil
                uniforms (ps:create "uGridAngle" (ps:@ post grid-angle)
                                    "uPopRange" (array (ps:@ erosion start)
                                                       (ps:@ erosion end))
                                    "uPopJitter" (ps:@ post pop-jitter)
                                    "uPopReach" (ps:@ post pop-reach)
                                    "uPopSteps" (ps:@ post pop-steps)
                                    "uPopGroup" (ps:@ post pop-group)
                                    "uPopBlob" (ps:@ post pop-blob)
                                    "uPopNoiseScale" (ps:@ post pop-noise-scale)))
     (ps:create fragment *halftone-fragment-source*
                stage (ratio-stage 1)
                mipmaps nil
                uniforms (ps:create "uGridAngle" (ps:@ post grid-angle)
                                    "uPaper" (ps:@ post paper)
                                    "uInk" (ps:@ post ink)))
     (ps:create fragment *grain-fragment-source*
                stage (ratio-stage 1)
                mipmaps nil
                uniforms (ps:create "uRagged" (ps:@ post ragged)
                                    "uDust" (ps:@ post dust)
                                    "uDropout" (ps:@ post dropout)
                                    "uPaper" (ps:@ post paper)
                                    "uInk" (ps:@ post ink))))))
