(require :sb-bsd-sockets)
(require :asdf)

(defpackage :yumatanemura-com
  (:use :cl)
  (:export :start :main))

(in-package :yumatanemura-com)

(load (merge-pathnames "../build.lisp" *load-truename*))

(defparameter *crlf* (coerce (list #\Return #\Linefeed) 'string))
(defparameter *port* 8080)
(defparameter *default-root* (merge-pathnames "../public/" *load-truename*))

(defun octets (string)
  (sb-ext:string-to-octets string :external-format :utf-8))

(defun request-parts (line)
  (remove "" (uiop:split-string line :separator '(#\Space))
          :test #'string=))

(defun read-request-head (stream limit)
  (let ((buffer (make-array 64
                            :element-type '(unsigned-byte 8)
                            :adjustable t
                            :fill-pointer 0)))
    (loop repeat limit
          for byte = (read-byte stream nil nil)
          while byte
          do (vector-push-extend byte buffer)
          when (and (>= (fill-pointer buffer) 4)
                    (= (aref buffer (- (fill-pointer buffer) 4)) 13)
                    (= (aref buffer (- (fill-pointer buffer) 3)) 10)
                    (= (aref buffer (- (fill-pointer buffer) 2)) 13)
                    (= (aref buffer (- (fill-pointer buffer) 1)) 10))
            return (sb-ext:octets-to-string buffer :external-format :utf-8))))

(defun content-type (path)
  (let ((type (string-downcase (or (pathname-type path) ""))))
    (cond ((member type '("html" "htm") :test #'string=)
           "text/html; charset=utf-8")
          ((string= type "js") "text/javascript; charset=utf-8")
          ((string= type "css") "text/css; charset=utf-8")
          ((string= type "svg") "image/svg+xml")
          ((string= type "png") "image/png")
          ((string= type "ico") "image/x-icon")
          (t "application/octet-stream"))))

(defun read-file (path)
  (with-open-file (in path :element-type '(unsigned-byte 8))
    (let ((buffer (make-array (file-length in)
                              :element-type '(unsigned-byte 8))))
      (read-sequence buffer in)
      buffer)))

(defun target-path (target root)
  (let* ((end (or (position #\? target) (length target)))
         (path (subseq target 0 end))
         (path (if (string= path "/") "/index.html" path))
         (relative (string-left-trim '(#\/) path)))
    (when (or (zerop (length relative))
              (search ".." relative)
              (find #\Null relative))
      (return-from target-path nil))
    (let ((file (merge-pathnames relative root)))
      (and (probe-file file)
           (pathname-name file)
           file))))

(defun response-head (status type length)
  (format nil
          "HTTP/1.1 ~a~aContent-Type: ~a~aContent-Length: ~d~aConnection: close~aCache-Control: no-store~a~a"
          status *crlf* type *crlf* length *crlf* *crlf* *crlf* *crlf*))

(defun respond (stream status type body &key head)
  (write-sequence (octets (response-head status type (length body))) stream)
  (unless head
    (write-sequence body stream))
  (finish-output stream))

(defun serve-script (stream method sources)
  (respond stream "200 OK" "text/javascript; charset=utf-8"
           (octets (yumatanemura-com.build:bundle-source sources))
           :head (string= method "HEAD")))

(defun serve-file (stream method file)
  (respond stream "200 OK" (content-type file)
           (read-file file)
           :head (string= method "HEAD")))

(defun serve (stream root)
  (let ((head (read-request-head stream 8192)))
    (if (null head)
        (respond stream "400 Bad Request" "text/plain; charset=utf-8"
                 (octets "Bad Request"))
        (let* ((line (subseq head 0 (or (position #\Return head) (length head))))
               (parts (request-parts line)))
          (if (< (length parts) 2)
              (respond stream "400 Bad Request" "text/plain; charset=utf-8"
                       (octets "Bad Request"))
              (let* ((method (first parts))
                     (target (second parts))
                     (path (subseq target 0 (or (position #\? target)
                                                (length target))))
                     (file (target-path target root)))
                (cond
                  ((not (member method '("GET" "HEAD") :test #'string=))
                   (respond stream "405 Method Not Allowed"
                            "text/plain; charset=utf-8"
                            (octets "Method Not Allowed")))
                  ((string= path "/scene.js")
                   (serve-script stream method yumatanemura-com.build:*sources*))
                  ((string= path "/boot.js")
                   (serve-script stream method yumatanemura-com.build:*boot-sources*))
                  ((null file)
                   (respond stream "404 Not Found" "text/plain; charset=utf-8"
                            (octets "Not Found")))
                  (t
                   (serve-file stream method file)))))))))

(defun handle-client (socket root)
  (let ((stream nil))
    (unwind-protect
         (progn
           (setf stream (sb-bsd-sockets:socket-make-stream
                         socket
                         :input t
                         :output t
                         :element-type '(unsigned-byte 8)
                         :buffering :none))
           (handler-case (serve stream root)
             (error (condition)
               (format *error-output* "~&~a~%" condition))))
      (when stream
        (ignore-errors (close stream)))
      (ignore-errors (sb-bsd-sockets:socket-close socket)))))

(defun start (&key (port *port*) (root-directory *default-root*))
  (let ((server (make-instance 'sb-bsd-sockets:inet-socket
                               :type :stream
                               :protocol :tcp))
        (root (pathname root-directory)))
    (setf (sb-bsd-sockets:sockopt-reuse-address server) t)
    (sb-bsd-sockets:socket-bind server
                                (sb-bsd-sockets:make-inet-address "127.0.0.1")
                                port)
    (sb-bsd-sockets:socket-listen server 32)
    (format t "~&http://localhost:~d~%" port)
    (finish-output)
    (unwind-protect
         (loop
           (handle-client (sb-bsd-sockets:socket-accept server) root))
      (ignore-errors (sb-bsd-sockets:socket-close server)))))

(defun main ()
  (let ((port-string (sb-ext:posix-getenv "PORT")))
    (start :port (if port-string
                     (parse-integer port-string :junk-allowed t)
                     *port*))))

(main)
