(defun compile-shader (gl type source)
  (let ((shader (ps:chain gl (create-shader type))))
    (ps:chain gl (shader-source shader source))
    (ps:chain gl (compile-shader shader))
    (if (ps:chain gl (get-shader-parameter shader (ps:getprop gl "COMPILE_STATUS")))
        shader
        (throw (ps:new (|Error| (ps:chain gl (get-shader-info-log shader))))))))

(defun make-program (gl vertex-source fragment-source)
  (let* ((program (ps:chain gl (create-program)))
         (vertex (compile-shader gl (ps:getprop gl "VERTEX_SHADER") vertex-source))
         (fragment (compile-shader gl (ps:getprop gl "FRAGMENT_SHADER") fragment-source)))
    (ps:chain gl (attach-shader program vertex))
    (ps:chain gl (attach-shader program fragment))
    (ps:chain gl (link-program program))
    (if (ps:chain gl (get-program-parameter program (ps:getprop gl "LINK_STATUS")))
        program
        (throw (ps:new (|Error| (ps:chain gl (get-program-info-log program))))))))

(defun make-buffer (gl target data)
  (let ((buffer (ps:chain gl (create-buffer))))
    (ps:chain gl (bind-buffer target buffer))
    (ps:chain gl (buffer-data target data (ps:getprop gl "STATIC_DRAW")))
    buffer))

(defun make-mesh (gl geometry)
  (let ((array-buffer (ps:getprop gl "ARRAY_BUFFER"))
        (element-array-buffer (ps:getprop gl "ELEMENT_ARRAY_BUFFER"))
        (indices (ps:@ geometry indices)))
    (ps:create position (make-buffer gl array-buffer
                                     (ps:new (|Float32Array| (ps:@ geometry positions))))
               normal (make-buffer gl array-buffer
                                   (ps:new (|Float32Array| (ps:@ geometry normals))))
               color (make-buffer gl array-buffer
                                  (ps:new (|Float32Array| (ps:@ geometry colors))))
               index (make-buffer gl element-array-buffer
                                  (ps:new (|Uint16Array| indices)))
               count (length indices))))

(defun bind-attribute (gl program buffer name size)
  (let ((location (ps:chain gl (get-attrib-location program name))))
    (when (>= location 0)
      (ps:chain gl (bind-buffer (ps:getprop gl "ARRAY_BUFFER") buffer))
      (ps:chain gl (enable-vertex-attrib-array location))
      (ps:chain gl (vertex-attrib-pointer location size
                                          (ps:getprop gl "FLOAT") nil 0 0)))))

(defun bind-mesh (gl program mesh)
  (bind-attribute gl program (ps:@ mesh position) "aPosition" 3)
  (bind-attribute gl program (ps:@ mesh normal) "aNormal" 3)
  (bind-attribute gl program (ps:@ mesh color) "aColor" 3)
  (ps:chain gl (bind-buffer (ps:getprop gl "ELEMENT_ARRAY_BUFFER") (ps:@ mesh index))))

(defun make-quad (gl)
  (ps:create position
             (make-buffer gl (ps:getprop gl "ARRAY_BUFFER")
                          (ps:new (|Float32Array| (array -1 -1 3 -1 -1 3))))))

(defun make-scene-program (gl settings)
  (let* ((scene (ps:@ settings scene))
         (program (make-program gl *scene-vertex-source* *scene-fragment-source*)))
    (ps:chain gl (use-program program))
    (ps:chain gl (uniform3fv (ps:chain gl (get-uniform-location program "uLightDirection"))
                             (ps:new (|Float32Array| (ps:@ scene light)))))
    (ps:chain gl (uniform1f (ps:chain gl (get-uniform-location program "uAmbient"))
                            (ps:@ scene ambient)))
    (ps:chain gl (uniform1f (ps:chain gl (get-uniform-location program "uDiffuse"))
                            (ps:@ scene diffuse)))
    (ps:create program program
               view-projection (ps:chain gl (get-uniform-location program "uViewProjection"))
               model (ps:chain gl (get-uniform-location program "uModel")))))

(defun make-target (gl width height depthp mipmaps)
  (let* ((texture-target (ps:getprop gl "TEXTURE_2D"))
         (rgba (ps:getprop gl "RGBA"))
         (unsigned-byte (ps:getprop gl "UNSIGNED_BYTE"))
         (linear (ps:getprop gl "LINEAR"))
         (mipmap-filter (ps:getprop gl "LINEAR_MIPMAP_LINEAR"))
         (clamp-to-edge (ps:getprop gl "CLAMP_TO_EDGE"))
         (min-filter (ps:getprop gl "TEXTURE_MIN_FILTER"))
         (mag-filter (ps:getprop gl "TEXTURE_MAG_FILTER"))
         (wrap-s (ps:getprop gl "TEXTURE_WRAP_S"))
         (wrap-t (ps:getprop gl "TEXTURE_WRAP_T"))
         (renderbuffer-target (ps:getprop gl "RENDERBUFFER"))
         (depth-component (ps:getprop gl "DEPTH_COMPONENT16"))
         (framebuffer-target (ps:getprop gl "FRAMEBUFFER"))
         (color-attachment (ps:getprop gl "COLOR_ATTACHMENT0"))
         (depth-attachment (ps:getprop gl "DEPTH_ATTACHMENT"))
         (complete (ps:getprop gl "FRAMEBUFFER_COMPLETE"))
         (texture (ps:chain gl (create-texture)))
         (depth nil)
         (framebuffer (ps:chain gl (create-framebuffer))))
    (ps:chain gl (bind-texture texture-target texture))
    (ps:chain gl (tex-parameteri texture-target min-filter
                                 (if mipmaps mipmap-filter linear)))
    (ps:chain gl (tex-parameteri texture-target mag-filter linear))
    (ps:chain gl (tex-parameteri texture-target wrap-s clamp-to-edge))
    (ps:chain gl (tex-parameteri texture-target wrap-t clamp-to-edge))
    (ps:chain gl (|texImage2D| texture-target 0 rgba width height 0
                               rgba unsigned-byte nil))
    (ps:chain gl (bind-framebuffer framebuffer-target framebuffer))
    (ps:chain gl (|framebufferTexture2D| framebuffer-target color-attachment
                                         texture-target texture 0))
    (when depthp
      (setf depth (ps:chain gl (create-renderbuffer)))
      (ps:chain gl (bind-renderbuffer renderbuffer-target depth))
      (ps:chain gl (renderbuffer-storage renderbuffer-target depth-component width height))
      (ps:chain gl (framebuffer-renderbuffer framebuffer-target depth-attachment
                                            renderbuffer-target depth)))
    (unless (= (ps:chain gl (check-framebuffer-status framebuffer-target)) complete)
      (throw (ps:new (|Error| "Framebuffer is incomplete."))))
    (ps:chain gl (bind-framebuffer framebuffer-target nil))
    (ps:create texture texture
               depth depth
               framebuffer framebuffer
               width width
               height height
               mipmaps mipmaps)))

(defun resize-target (gl target width height)
  (unless (and (= (ps:@ target width) width)
               (= (ps:@ target height) height))
    (let* ((texture-target (ps:getprop gl "TEXTURE_2D"))
           (rgba (ps:getprop gl "RGBA"))
           (unsigned-byte (ps:getprop gl "UNSIGNED_BYTE"))
           (renderbuffer-target (ps:getprop gl "RENDERBUFFER"))
           (depth-component (ps:getprop gl "DEPTH_COMPONENT16")))
      (ps:chain gl (bind-texture texture-target (ps:@ target texture)))
      (ps:chain gl (|texImage2D| texture-target 0 rgba width height 0
                                 rgba unsigned-byte nil))
      (when (ps:@ target depth)
        (ps:chain gl (bind-renderbuffer renderbuffer-target (ps:@ target depth)))
        (ps:chain gl (renderbuffer-storage renderbuffer-target depth-component width height)))
      (setf (ps:@ target width) width)
      (setf (ps:@ target height) height))))

(defun make-scene-target (gl width height samples)
  (if (<= samples 1)
      (let ((resolve (make-target gl width height t nil)))
        (ps:create framebuffer (ps:@ resolve framebuffer)
                   color nil
                   depth nil
                   resolve resolve
                   samples 1
                   width width
                   height height))
      (let* ((resolve (make-target gl width height nil nil))
             (framebuffer (ps:chain gl (create-framebuffer)))
             (color (ps:chain gl (create-renderbuffer)))
             (depth (ps:chain gl (create-renderbuffer)))
             (renderbuffer-target (ps:getprop gl "RENDERBUFFER"))
             (framebuffer-target (ps:getprop gl "FRAMEBUFFER"))
             (color-attachment (ps:getprop gl "COLOR_ATTACHMENT0"))
             (depth-attachment (ps:getprop gl "DEPTH_ATTACHMENT"))
             (rgba8 (ps:getprop gl "RGBA8"))
             (depth-component (ps:getprop gl "DEPTH_COMPONENT16"))
             (complete (ps:getprop gl "FRAMEBUFFER_COMPLETE")))
        (ps:chain gl (bind-framebuffer framebuffer-target framebuffer))
        (ps:chain gl (bind-renderbuffer renderbuffer-target color))
        (ps:chain gl (renderbuffer-storage-multisample renderbuffer-target samples
                                                       rgba8 width height))
        (ps:chain gl (framebuffer-renderbuffer framebuffer-target color-attachment
                                               renderbuffer-target color))
        (ps:chain gl (bind-renderbuffer renderbuffer-target depth))
        (ps:chain gl (renderbuffer-storage-multisample renderbuffer-target samples
                                                       depth-component width height))
        (ps:chain gl (framebuffer-renderbuffer framebuffer-target depth-attachment
                                               renderbuffer-target depth))
        (unless (= (ps:chain gl (check-framebuffer-status framebuffer-target)) complete)
          (throw (ps:new (|Error| "Multisample framebuffer is incomplete."))))
        (ps:chain gl (bind-framebuffer framebuffer-target nil))
        (ps:create framebuffer framebuffer
                   color color
                   depth depth
                   resolve resolve
                   samples samples
                   width width
                   height height))))

(defun resize-scene-target (gl scene width height)
  (unless (and (= (ps:@ scene width) width)
               (= (ps:@ scene height) height))
    (if (<= (ps:@ scene samples) 1)
        (resize-target gl (ps:@ scene resolve) width height)
        (let* ((renderbuffer-target (ps:getprop gl "RENDERBUFFER"))
               (rgba8 (ps:getprop gl "RGBA8"))
               (depth-component (ps:getprop gl "DEPTH_COMPONENT16"))
               (samples (ps:@ scene samples)))
          (ps:chain gl (bind-renderbuffer renderbuffer-target (ps:@ scene color)))
          (ps:chain gl (renderbuffer-storage-multisample renderbuffer-target samples
                                                         rgba8 width height))
          (ps:chain gl (bind-renderbuffer renderbuffer-target (ps:@ scene depth)))
          (ps:chain gl (renderbuffer-storage-multisample renderbuffer-target samples
                                                         depth-component width height))
          (resize-target gl (ps:@ scene resolve) width height)))
    (setf (ps:@ scene width) width)
    (setf (ps:@ scene height) height)))

(defun bind-target (gl target)
  (ps:chain gl (bind-framebuffer (ps:getprop gl "FRAMEBUFFER") (ps:@ target framebuffer)))
  (ps:chain gl (viewport 0 0 (ps:@ target width) (ps:@ target height))))

(defun bind-scene-target (gl scene)
  (ps:chain gl (bind-framebuffer (ps:getprop gl "FRAMEBUFFER") (ps:@ scene framebuffer)))
  (ps:chain gl (viewport 0 0 (ps:@ scene width) (ps:@ scene height))))

(defun resolve-scene-target (gl scene)
  (let ((resolve (ps:@ scene resolve)))
    (when (> (ps:@ scene samples) 1)
      (ps:chain gl (bind-framebuffer (ps:getprop gl "READ_FRAMEBUFFER")
                                     (ps:@ scene framebuffer)))
      (ps:chain gl (bind-framebuffer (ps:getprop gl "DRAW_FRAMEBUFFER")
                                     (ps:@ resolve framebuffer)))
      (ps:chain gl (blit-framebuffer 0 0 (ps:@ scene width) (ps:@ scene height)
                                     0 0 (ps:@ resolve width) (ps:@ resolve height)
                                     (ps:getprop gl "COLOR_BUFFER_BIT")
                                     (ps:getprop gl "NEAREST"))))
    resolve))

(defun generate-mipmaps (gl target)
  (let ((texture-target (ps:getprop gl "TEXTURE_2D")))
    (ps:chain gl (bind-texture texture-target (ps:@ target texture)))
    (ps:chain gl (generate-mipmap texture-target))))

(defun bind-screen (gl canvas)
  (ps:chain gl (bind-framebuffer (ps:getprop gl "FRAMEBUFFER") nil))
  (ps:chain gl (viewport 0 0 (ps:@ canvas width) (ps:@ canvas height))))
