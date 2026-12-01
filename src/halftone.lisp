(defun halftone-passes (settings)
  (let* ((post (ps:@ settings post))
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
                mipmaps t
                uniforms (ps:create "uDirection" (array 0 1)
                                    "uLevels" 0
                                    "uBlurRadius" (ps:@ post blur-radius)))
     (ps:create fragment *cell-fragment-source*
                stage (grid-stage angle)
                mipmaps nil
                uniforms (ps:create "uGridAngle" (ps:@ post grid-angle)))
     (ps:create fragment *halftone-fragment-source*
                stage (ratio-stage 1)
                mipmaps t
                uniforms (ps:create "uGridAngle" (ps:@ post grid-angle)
                                    "uPaper" (ps:@ post paper)
                                    "uInk" (ps:@ post ink)))
     (ps:create fragment *frost-fragment-source*
                stage (ratio-stage 1)
                mipmaps nil
                uniforms (ps:create "uAperture" (ps:@ (ps:@ post frost) aperture)
                                    "uSoftness" (ps:@ (ps:@ post frost) softness)
                                    "uFeather" (ps:@ (ps:@ post frost) feather)
                                    "uBlurGrow" (ps:@ (ps:@ post frost) blur-grow)
                                    "uBlur" (ps:@ (ps:@ post frost) blur)
                                    "uSheetDensity" (ps:@ (ps:@ post frost) sheet-density)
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
