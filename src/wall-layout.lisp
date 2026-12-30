(defun wall-mode-settings (mode)
  (if (string= mode "mobile")
      (ps:create gap 9
                 ref-width 366
                 max-scale 1.2
                 height-cap 553.5
                 auto-aspect 0.92
                 auto-cycle 4
                 area-resolution 16
                 auto-small-min 4500
                 auto-small-max 7500
                 xs-min 8200
                 xs-max 11800
                 auto-large-min 12500
                 auto-large-max 17500
                 s-min 18500
                 s-max 23500
                 m-min 24500
                 m-max 31500
                 l-min 58000
                 l-max 82000
                 xl-min 117000
                 xl-max 153000)
      (ps:create gap 12
                 ref-width 1020
                 height-cap (/ 6108 7)
                 auto-aspect 0.92
                 auto-cycle 4
                 area-resolution 16
                 auto-small-min 14000
                 auto-small-max 22000
                 xs-min 24000
                 xs-max 32000
                 auto-large-min 36000
                 auto-large-max 46000
                 s-min 48000
                 s-max 62000
                 m-min 68000
                 m-max 96000
                 l-min 165000
                 l-max 225000
                 xl-min 337500
                 xl-max 445500)))

(defun wall-id-hash (id)
  (let ((hash 7))
    (dotimes (i (length id))
      (setf hash
            (mod (+ (* hash 31) (ps:chain id (char-code-at i))) 997)))
    hash))

(defun wall-aspect (item)
  (let ((aspect (ps:@ item aspect)))
    (if (and aspect (> aspect 0))
        aspect
        (/ (max 1 (or (ps:@ item width) 1))
           (max 1 (or (ps:@ item height) 1))))))

(defun wall-pick-area (hash low high resolution)
  (let ((steps (max 1 (- resolution 1))))
    (+ low (* (- high low) (/ (mod hash resolution) steps)))))

(defun wall-target-area (item aspect settings)
  (let* ((hint (ps:@ item hint))
         (hash (wall-id-hash (or (ps:@ item id) "")))
         (resolution (ps:@ settings area-resolution))
         (pick (lambda (low high)
                 (wall-pick-area hash low high resolution))))
    (cond
      ((and hint (string= hint "xs")) (funcall pick (ps:@ settings xs-min) (ps:@ settings xs-max)))
      ((and hint (string= hint "s")) (funcall pick (ps:@ settings s-min) (ps:@ settings s-max)))
      ((and hint (string= hint "m")) (funcall pick (ps:@ settings m-min) (ps:@ settings m-max)))
      ((and hint (string= hint "l")) (funcall pick (ps:@ settings l-min) (ps:@ settings l-max)))
      ((and hint (string= hint "xl")) (funcall pick (ps:@ settings xl-min) (ps:@ settings xl-max)))
      (t
       (if (and (>= aspect (ps:@ settings auto-aspect))
                (/= (mod hash (ps:@ settings auto-cycle)) 0))
           (funcall pick (ps:@ settings auto-large-min) (ps:@ settings auto-large-max))
           (funcall pick (ps:@ settings auto-small-min) (ps:@ settings auto-small-max)))))))

(defun wall-item-size (item width settings)
  (let* ((aspect (wall-aspect item))
         (raw-scale (/ width (ps:@ settings ref-width)))
         (scale (min raw-scale
                     (or (ps:@ settings max-scale) raw-scale)))
         (area (* (wall-target-area item aspect settings) scale scale))
         (w (sqrt (* area aspect)))
         (h (sqrt (/ area aspect)))
         (cap (* (ps:@ settings height-cap) scale))
         (fit (min 1 (/ width w) (/ cap h))))
    (ps:create w (* w fit) h (* h fit))))

(defun wall-affinity-keys (item)
  (let ((affinity (ps:@ item affinity))
        (keys (array)))
    (when (and affinity (> (ps:@ affinity length) 0))
      (let ((tokens (ps:chain affinity (trim) (split (ps:regex "/\\s+/")))))
        (dotimes (i (ps:@ tokens length))
          (let ((token (aref tokens i)))
            (when (and (> (ps:@ token length) 0)
                       (< (ps:chain keys (index-of token)) 0))
              (ps:chain keys (push token)))))))
    keys))

(defun wall-affinity-key (item)
  (let ((keys (wall-affinity-keys item)))
    (if (> (ps:@ keys length) 0)
        (aref keys 0)
        "")))

(defun wall-affinity-groups (items)
  (let ((groups (array))
        (loose (array)))
    (dotimes (i (ps:@ items length))
      (let ((keys (wall-affinity-keys (aref items i))))
        (if (> (ps:@ keys length) 0)
            (dotimes (k (ps:@ keys length))
              (let* ((key (aref keys k))
                     (group (ps:chain groups
                                      (find (lambda (g)
                                              (string= (ps:@ g key) key))))))
                (if group
                    (ps:chain (ps:@ group members) (push i))
                    (ps:chain groups
                              (push (ps:create key key members (array i)))))))
            (ps:chain loose
                      (push (ps:create key "" members (array i)))))))
    (ps:chain groups (concat loose))))

(defun wall-basic-order (sizes count metric)
  (let ((order (array)))
    (dotimes (i count)
      (ps:chain order (push i)))
    (ps:chain order
              (sort (lambda (a b)
                      (let* ((sa (aref sizes a))
                             (sb (aref sizes b))
                             (va (cond
                                   ((= metric 0) (* (ps:@ sa w) (ps:@ sa h)))
                                   ((= metric 1) (+ (ps:@ sa w) (ps:@ sa h)))
                                   (t (ps:@ sa w))))
                             (vb (cond
                                   ((= metric 0) (* (ps:@ sb w) (ps:@ sb h)))
                                   ((= metric 1) (+ (ps:@ sb w) (ps:@ sb h)))
                                   (t (ps:@ sb w)))))
                        (if (/= va vb)
                            (- vb va)
                            (- a b))))))
    order))

(defun wall-group-order (sizes groups items sum-mode)
  (let ((order (array))
        (ranked (array)))
    (dotimes (g (ps:@ groups length))
      (let* ((group (aref groups g))
             (key (ps:@ group key))
             (all-members (ps:@ group members))
             (members (array))
             (first-index 0)
             (max-area 0)
             (sum-area 0))
        (dotimes (k (ps:@ all-members length))
          (let ((index (aref all-members k)))
            (when (or (= (ps:@ key length) 0)
                      (string= (wall-affinity-key (aref items index)) key))
              (ps:chain members (push index)))))
        (when (> (ps:@ members length) 0)
          (setf first-index (aref members 0))
          (dotimes (k (ps:@ members length))
            (let* ((s (aref sizes (aref members k)))
                   (area (* (ps:@ s w) (ps:@ s h))))
              (setf max-area (max max-area area))
              (incf sum-area area)))
          ;; Extra-key members claim adjacent slots before single-key members.
          (ps:chain members
                    (sort (lambda (a b)
                            (let ((keys-a (ps:@ (wall-affinity-keys (aref items a)) length))
                                  (keys-b (ps:@ (wall-affinity-keys (aref items b)) length))
                                  (area-a (* (ps:@ (aref sizes a) w)
                                             (ps:@ (aref sizes a) h)))
                                  (area-b (* (ps:@ (aref sizes b) w)
                                             (ps:@ (aref sizes b) h))))
                              (cond
                                ((/= keys-a keys-b) (- keys-b keys-a))
                                ((/= area-a area-b) (- area-b area-a))
                                (t (- a b)))))))
          (ps:chain ranked
                    (push (ps:create members members
                                     area (if sum-mode sum-area max-area)
                                     first-index first-index))))))
    (ps:chain ranked
              (sort (lambda (a b)
                      (let ((va (ps:@ a area))
                            (vb (ps:@ b area)))
                        (if (/= va vb)
                            (- vb va)
                            (- (ps:@ a first-index) (ps:@ b first-index)))))))
    (dotimes (g (ps:@ ranked length))
      (let ((members (ps:@ (aref ranked g) members)))
        (dotimes (k (ps:@ members length))
          (ps:chain order (push (aref members k))))))
    order))

(defun wall-candidate-orders (items width settings)
  (let* ((count (ps:@ items length))
         (sizes (array))
         (groups (wall-affinity-groups items)))
    (dotimes (i count)
      (setf (aref sizes i) (wall-item-size (aref items i) width settings)))
    (ps:create sizes sizes
               groups groups
               orders (array
                       (wall-basic-order sizes count 0)
                       (wall-basic-order sizes count 1)
                       (wall-basic-order sizes count 2)
                       (wall-group-order sizes groups items ps:false)
                       (wall-group-order sizes groups items t)))))

(defun wall-prune-rects (rects)
  ;; Inline per-pair checks; calls here dominate layout time.
  (let ((kept (array))
        (count (ps:@ rects length)))
    (dotimes (i count)
      (let* ((r (aref rects i))
             (rx (ps:@ r x))
             (ry (ps:@ r y))
             (rw (ps:@ r w))
             (rh (ps:@ r h))
             (rx2 (+ rx rw))
             (ry2 (+ ry rh))
             (drop (or (<= rw 1e-6) (<= rh 1e-6))))
        (unless drop
          (let ((j 0))
            (loop while (and (< j count) (not drop))
                  do (progn
                       (when (/= i j)
                         (let* ((o (aref rects j))
                                (ox (ps:@ o x))
                                (oy (ps:@ o y))
                                (ow (ps:@ o w))
                                (oh (ps:@ o h)))
                           (when (and (>= rx (- ox 1e-6))
                                      (>= ry (- oy 1e-6))
                                      (<= rx2 (+ ox ow 1e-6))
                                      (<= ry2 (+ oy oh 1e-6)))
                             (if (and (<= (abs (- rx ox)) 1e-6)
                                      (<= (abs (- ry oy)) 1e-6)
                                      (<= (abs (- rw ow)) 1e-6)
                                      (<= (abs (- rh oh)) 1e-6))
                                 (when (< j i)
                                   (setf drop t))
                                 (setf drop t)))))
                       (incf j)))))
        (unless drop
          (ps:chain kept (push r)))))
    (ps:chain kept
              (sort (lambda (a b)
                      (cond
                        ((/= (ps:@ a x) (ps:@ b x))
                         (- (ps:@ a x) (ps:@ b x)))
                        ((/= (ps:@ a y) (ps:@ b y))
                         (- (ps:@ a y) (ps:@ b y)))
                        ((/= (ps:@ a w) (ps:@ b w))
                         (- (ps:@ a w) (ps:@ b w)))
                        (t (- (ps:@ a h) (ps:@ b h)))))))
    kept))

(defun wall-split-rects (rects x y fw fh)
  (let ((pieces (array))
        (eps 1e-6)
        (px2 (+ x fw))
        (py2 (+ y fh)))
    (dotimes (i (ps:@ rects length))
      (let* ((r (aref rects i))
             (rx (ps:@ r x))
             (ry (ps:@ r y))
             (rw (ps:@ r w))
             (rh (ps:@ r h))
             (rx2 (+ rx rw))
             (ry2 (+ ry rh)))
        (if (or (>= x (- rx2 eps))
                (<= px2 (+ rx eps))
                (>= y (- ry2 eps))
                (<= py2 (+ ry eps)))
            (ps:chain pieces (push r))
            (progn
              (when (> x (+ rx eps))
                (ps:chain pieces
                          (push (ps:create x rx y ry
                                           w (- x rx) h rh))))
              (when (< px2 (- rx2 eps))
                (ps:chain pieces
                          (push (ps:create x px2 y ry
                                           w (- rx2 px2) h rh))))
              (when (> y (+ ry eps))
                (ps:chain pieces
                          (push (ps:create x rx y ry
                                           w rw h (- y ry)))))
              (when (< py2 (- ry2 eps))
                (ps:chain pieces
                          (push (ps:create x rx y py2
                                           w rw h (- ry2 py2)))))))))
    (wall-prune-rects pieces)))

(defun wall-rect-edge-distance (ax ay aw ah bx by bw bh)
  (let* ((dx (max 0 (- bx (+ ax aw)) (- ax (+ bx bw))))
         (dy (max 0 (- by (+ ay ah)) (- ay (+ by bh)))))
    (sqrt (+ (* dx dx) (* dy dy)))))

(defun wall-affinity-excess (placed keys cx cy fw fh gap)
  (let ((excess 0))
    (dotimes (k (ps:@ keys length))
      (let ((key (aref keys k))
            (nearest -1))
        (dotimes (i (ps:@ placed length))
          (let ((p (aref placed i)))
            (when (>= (ps:chain (ps:@ p keys) (index-of key)) 0)
              (let* ((px (ps:@ p x))
                     (py (ps:@ p y))
                     (dx (max 0 (- px (+ cx fw)) (- cx (+ px (ps:@ p w)))))
                     (dy (max 0 (- py (+ cy fh)) (- cy (+ py (ps:@ p h)))))
                     (d (sqrt (+ (* dx dx) (* dy dy)))))
                (when (or (< nearest 0) (< d nearest))
                  (setf nearest d))))))
        (when (>= nearest 0)
          (incf excess (max 0 (- nearest gap))))))
    excess))

(defun wall-shares-affinity-key-p (keys other-keys)
  (let ((shared ps:false))
    (dotimes (i (ps:@ keys length))
      (when (or shared
                (>= (ps:chain other-keys (index-of (aref keys i))) 0))
        (setf shared t)))
    shared))

(defun wall-candidate-better-p (a b)
  (if (not b)
      t
      (cond
        ((/= (ps:@ a score) (ps:@ b score))
         (< (ps:@ a score) (ps:@ b score)))
        ((/= (ps:@ a res-width) (ps:@ b res-width))
         (< (ps:@ a res-width) (ps:@ b res-width)))
        ((/= (ps:@ a res-area) (ps:@ b res-area))
         (< (ps:@ a res-area) (ps:@ b res-area)))
        ((> (abs (- (ps:@ a center-dist) (ps:@ b center-dist))) 1e-7)
         (< (ps:@ a center-dist) (ps:@ b center-dist)))
        ((/= (ps:@ a x) (ps:@ b x))
         (< (ps:@ a x) (ps:@ b x)))
        ((/= (ps:@ a side) (ps:@ b side))
         (< (ps:@ a side) (ps:@ b side)))
        (t (< (ps:@ a order) (ps:@ b order))))))

(defun wall-pack-candidate (items sizes order width gap)
  (let* ((count (ps:@ items length))
         (usable (+ width gap))
         (bound 0)
         (free (array))
         (placements (array))
         (placed (array))
         (anchor nil)
         (height 0))
    (dotimes (i count)
      (incf bound (+ (ps:@ (aref sizes i) h) gap)))
    (when (> count 0)
      (ps:chain free (push (ps:create x 0 y 0 w usable h bound))))
    (dotimes (step count)
      (let* ((index (aref order step))
             (item (aref items index))
             (size (aref sizes index))
             (w (ps:@ size w))
             (h (ps:@ size h))
             (fw (+ w gap))
             (fh (+ h gap))
             (keys (wall-affinity-keys item))
             (best (if (= step 0)
                       (ps:create x (/ (- width w) 2)
                                  y 0
                                  score 0
                                  res-width (- usable fw)
                                  res-area (- (* usable bound) (* fw fh))
                                  center-dist 0
                                  side 0
                                  order 0)
                       nil))
             (candidate-order 0)
             (min-excess nil))
        (when (> step 0)
          (dotimes (ri (ps:@ free length))
            (let* ((fr (aref free ri))
                   (fx (ps:@ fr x))
                   (fy (ps:@ fr y))
                   (fwidth (ps:@ fr w))
                   (fheight (ps:@ fr h)))
              (when (and (>= (+ fwidth 1e-6) fw)
                         (>= (+ fheight 1e-6) fh))
                (let ((left-x fx)
                      (right-x (- (+ fx fwidth) fw)))
                  (dotimes (side 2)
                    (let ((cx (if (= side 0) left-x right-x)))
                      (when (or (= side 0)
                                (> (abs (- cx left-x)) 1e-9))
                        (let* ((cy fy)
                               (same-side-only
                                (and anchor
                                     (wall-shares-affinity-key-p
                                      keys (ps:@ anchor keys))
                                     (< (+ cy 1e-6)
                                        (+ (ps:@ anchor y)
                                           (ps:@ anchor h)))))
                               (allowed
                                (or (not same-side-only)
                                    (< (+ cx (/ w 2))
                                       (- (/ width 2) 1e-6)))))
                          (when allowed
                            (let ((excess (wall-affinity-excess
                                           placed keys cx cy w h gap)))
                              (when (or (null min-excess)
                                        (< excess (- min-excess 1e-9)))
                                (setf min-excess excess
                                      best nil))
                              (when (<= excess (+ min-excess 1e-9))
                                (let* ((score (+ cy (* 8 excess)))
                                       (center-dist
                                        (abs (- (+ cx (/ w 2)) (/ width 2))))
                                       (cand (ps:create
                                              x cx
                                              y cy
                                              score score
                                              res-width (- fwidth fw)
                                              res-area (- (* fwidth fheight) (* fw fh))
                                              center-dist center-dist
                                              side side
                                              order candidate-order)))
                                  (when (wall-candidate-better-p cand best)
                                    (setf best cand))
                                  (incf candidate-order))))))))))))))
        (unless best
          (setf best (ps:create x 0 y height score 0
                                res-width 0 res-area 0
                                center-dist 0
                                side 0 order 0)))
        (when (and (= step 0) (> (ps:@ keys length) 0))
          (setf anchor (ps:create x (ps:@ best x)
                                  y (ps:@ best y)
                                  w w
                                  h h
                                  keys keys)))
        (ps:chain placed
                  (push (ps:create x (ps:@ best x)
                                   y (ps:@ best y)
                                   w w
                                   h h
                                   keys keys)))
        (setf (aref placements index)
              (ps:create id (ps:@ item id)
                         x (ps:@ best x)
                         y (ps:@ best y)
                         w w
                         h h))
        (setf height (max height (+ (ps:@ best y) h)))
        (setf free (wall-split-rects free
                                     (ps:@ best x)
                                     (ps:@ best y)
                                     fw fh))
        (when (= step 0)
          (let ((offset (* 3 gap))
                (raised (array)))
            (dotimes (ri (ps:@ free length))
              (let ((fr (aref free ri)))
                (if (<= (abs (ps:@ fr y)) 1e-9)
                    (when (> (ps:@ fr h) offset)
                      (ps:chain raised
                                (push (ps:create x (ps:@ fr x)
                                                 y offset
                                                 w (ps:@ fr w)
                                                 h (- (ps:@ fr h) offset)))))
                    (ps:chain raised (push fr)))))
            (setf free (wall-prune-rects raised))))))
    (ps:create height height placements placements)))

(defun wall-rect-distance (a b)
  (wall-rect-edge-distance
   (ps:@ a x) (ps:@ a y) (ps:@ a w) (ps:@ a h)
   (ps:@ b x) (ps:@ b y) (ps:@ b w) (ps:@ b h)))

(defun wall-mst-max-edge (rects)
  (let ((count (ps:@ rects length)))
    (if (< count 2)
        0
        (let ((used (array))
              (best (array))
              (max-edge 0))
          (dotimes (i count)
            (ps:chain used (push ps:false))
            (ps:chain best (push 0)))
          (setf (aref used 0) t)
          (dotimes (i count)
            (setf (aref best i)
                  (wall-rect-distance (aref rects 0) (aref rects i))))
          (dotimes (step (- count 1))
            (let ((next -1)
                  (next-edge 0))
              (dotimes (i count)
                (unless (aref used i)
                  (when (or (< next 0) (< (aref best i) next-edge))
                    (setf next i
                          next-edge (aref best i)))))
              (setf (aref used next) t)
              (setf max-edge (max max-edge next-edge))
              (dotimes (i count)
                (unless (aref used i)
                  (let ((d (wall-rect-distance (aref rects next)
                                               (aref rects i))))
                    (when (< d (aref best i))
                      (setf (aref best i) d)))))))
          max-edge))))

(defun wall-affinity-penalty (items placements gap &optional groups)
  (let ((groups (or groups (wall-affinity-groups items)))
        (penalty 0))
    (dotimes (g (ps:@ groups length))
      (let ((key (ps:@ (aref groups g) key))
            (members (ps:@ (aref groups g) members)))
        (when (and (> (ps:@ key length) 0)
                   (>= (ps:@ members length) 2))
          (let ((rects (array)))
            (dotimes (k (ps:@ members length))
              (ps:chain rects
                        (push (aref placements (aref members k)))))
            (incf penalty
                  (max 0 (- (wall-mst-max-edge rects) gap)))))))
    penalty))

(defun wall-layout-score (items placements height width gap &optional groups)
  (let ((count (ps:@ items length))
        (area-sum 0)
        (cx-sum 0))
    (dotimes (i count)
      (let* ((p (aref placements i))
             (area (* (ps:@ p w) (ps:@ p h))))
        (incf area-sum area)
        (incf cx-sum (* (+ (ps:@ p x) (/ (ps:@ p w) 2)) area))))
    (let ((centroid (if (> area-sum 0) (/ cx-sum area-sum) 0)))
      (+ height
         (abs (- centroid (/ width 2)))
         (* 2 (wall-affinity-penalty items placements gap groups))))))

(defun wall-layout (items width gap &optional settings)
  (let* ((settings (or settings (wall-mode-settings "desktop")))
         (width (max 1 (or width 1)))
         (gap (max 0 (or gap 0)))
         (count (ps:@ items length)))
    (if (= count 0)
        (ps:create height 0 placements (array))
        (let* ((computed (wall-candidate-orders items width settings))
               (sizes (ps:@ computed sizes))
               (groups (ps:@ computed groups))
               (orders (ps:@ computed orders))
               (best nil)
               (best-score 0))
          (dotimes (c (ps:@ orders length))
            (let* ((layout (wall-pack-candidate
                            items sizes (aref orders c) width gap))
                   (score (wall-layout-score
                           items
                           (ps:@ layout placements)
                           (ps:@ layout height)
                           width gap groups)))
              (when (or (not best) (< score best-score))
                (setf best layout
                      best-score score))))
          best))))

(defun wall-layout-mode (items width mode)
  (let ((settings (wall-mode-settings mode)))
    (wall-layout items width (ps:@ settings gap) settings)))
