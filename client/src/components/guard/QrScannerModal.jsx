import React, { useEffect, useState, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { AlertCircle, Camera, AlertTriangle, X, RefreshCw } from 'lucide-react';

export const QrScannerModal = ({ isOpen, onClose, onScanSuccess }) => {
  const [cameraError, setCameraError] = useState(null);
  const [invalidScanMessage, setInvalidScanMessage] = useState('');
  const [isInitializing, setIsInitializing] = useState(true);

  const scannerRef = useRef(null);
  const readerElementId = 'qr-camera-stream';

  useEffect(() => {
    let html5QrCode = null;
    let isCancelled = false;

    if (!isOpen) {
      setCameraError(null);
      setInvalidScanMessage('');
      setIsInitializing(true);
      return;
    }

    const startScanner = async () => {
      setIsInitializing(true);
      setCameraError(null);
      setInvalidScanMessage('');

      // Check secure context
      if (
        window.location.protocol !== 'https:' &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        setCameraError(
          'Camera access requires a secure (HTTPS) connection. Please enter the 6-digit pass code manually.'
        );
        setIsInitializing(false);
        return;
      }

      try {
        html5QrCode = new Html5Qrcode(readerElementId);
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (isCancelled) return;
            const cleanText = decodedText ? decodedText.trim() : '';

            // Validate that the scanned QR is a 6-digit pass code
            if (!/^\d{6}$/.test(cleanText)) {
              setInvalidScanMessage(
                'This is not a valid pass QR. Please scan a 6-digit Smart Society gate pass.'
              );
              return;
            }

            // Valid code detected! Stop scanner and trigger success
            setInvalidScanMessage('');
            if (html5QrCode && html5QrCode.isScanning) {
              html5QrCode
                .stop()
                .then(() => {
                  html5QrCode.clear();
                  onScanSuccess(cleanText);
                })
                .catch(() => {
                  onScanSuccess(cleanText);
                });
            } else {
              onScanSuccess(cleanText);
            }
          },
          () => {
            // Frame parse error: standard video frame without QR, ignore silently
          }
        );

        if (!isCancelled) {
          setIsInitializing(false);
        }
      } catch (err) {
        if (isCancelled) return;
        setIsInitializing(false);
        console.error('[QR Scanner] Error initializing camera:', err);

        const errMsg = err?.name || err?.message || String(err);
        if (
          errMsg.includes('NotAllowedError') ||
          errMsg.includes('PermissionDeniedError') ||
          errMsg.includes('Permission')
        ) {
          setCameraError(
            'Camera permission was denied. Please grant camera permission in your browser or enter the 6-digit pass code manually.'
          );
        } else if (
          errMsg.includes('NotFoundError') ||
          errMsg.includes('DevicesNotFoundError') ||
          errMsg.includes('no camera')
        ) {
          setCameraError(
            'No camera was detected on this device. Please enter the 6-digit pass code manually.'
          );
        } else {
          setCameraError(
            'Unable to access camera. Please check camera permissions or enter the 6-digit code manually.'
          );
        }
      }
    };

    // Small delay to ensure modal DOM element exists
    const timer = setTimeout(() => {
      startScanner();
    }, 200);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      if (scannerRef.current) {
        if (scannerRef.current.isScanning) {
          scannerRef.current
            .stop()
            .then(() => scannerRef.current.clear())
            .catch(() => {});
        } else {
          try {
            scannerRef.current.clear();
          } catch {}
        }
        scannerRef.current = null;
      }
    };
  }, [isOpen, onScanSuccess]);

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Scan Visitor QR Pass"
      description="Point your device camera at the visitor's QR code."
      size="md"
      footer={
        <Button variant="outline" size="sm" onClick={onClose} fullWidth>
          Close & Enter Code Manually
        </Button>
      }
    >
      <div className="flex flex-col items-center justify-center space-y-4">
        {/* Camera stream view container */}
        <div className="relative w-full max-w-xs aspect-square bg-slate-900 rounded-xl overflow-hidden border border-border shadow-dropdown flex items-center justify-center">
          {/* Target for Html5Qrcode rendering */}
          <div id={readerElementId} className="w-full h-full" />

          {/* Initializing Spinner */}
          {isInitializing && !cameraError && (
            <div className="absolute inset-0 bg-slate-900/80 flex flex-col items-center justify-center text-white p-4">
              <RefreshCw className="w-8 h-8 animate-spin text-accent mb-2" />
              <p className="text-xs font-medium">Starting camera...</p>
            </div>
          )}

          {/* Camera Error Message Overlay */}
          {cameraError && (
            <div className="absolute inset-0 bg-white p-6 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3 border border-amber-200">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-semibold text-teal-deep">Camera Unavailable</h4>
              <p className="text-xs text-slate-500 mt-1 mb-4 leading-relaxed">
                {cameraError}
              </p>
              <Button variant="primary" size="sm" onClick={onClose}>
                Use Manual Code Entry
              </Button>
            </div>
          )}
        </div>

        {/* Invalid scan banner (keep scanning) */}
        {invalidScanMessage && (
          <div className="w-full p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold">Invalid QR</span>
              <p className="mt-0.5">{invalidScanMessage}</p>
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-400 text-center">
          Hold steady inside the square frame. If scanning is slow, tap below to type the 6-digit code.
        </p>
      </div>
    </Modal>
  );
};

export default QrScannerModal;
