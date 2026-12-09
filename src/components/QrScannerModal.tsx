import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

interface QrScannerModalProps {
  action: 'ENTRADA' | 'SALIDA';
  expectedToken: string;
  onClose: () => void;
  onVerified: (scannedToken: string) => Promise<void>;
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

function extractQrToken(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { token?: unknown; workshopQrToken?: unknown };
      if (typeof parsed.token === 'string') return parsed.token.trim();
      if (typeof parsed.workshopQrToken === 'string') return parsed.workshopQrToken.trim();
    } catch {
      // Treat as raw string
    }
  }
  if (trimmed.toUpperCase().startsWith('MCQR:')) {
    return trimmed.slice(5).trim();
  }
  return trimmed;
}

function decodeImageDataWithJsQr(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): string | null {
  const imageData = ctx.getImageData(0, 0, width, height);
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data ? result.data : null;
}

export function QrScannerModal({
  action,
  expectedToken,
  onClose,
  onVerified,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const verifyingRef = useRef(false);
  const detectorRef = useRef<NativeBarcodeDetector | null>(null);
  const lastInvalidRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [scanError, setScanError] = useState('');
  const [verifiedToken, setVerifiedToken] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (ctor) {
      try {
        detectorRef.current = new ctor({ formats: ['qr_code'] });
      } catch {
        detectorRef.current = null;
      }
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedValue = useCallback(
    async (rawValue: string) => {
      if (verifyingRef.current || submitting) return;
      const extracted = extractQrToken(rawValue);
      if (!extracted) return;

      const normalizedExpected = expectedToken.trim().toUpperCase();
      const normalizedScanned = extracted.toUpperCase();

      if (normalizedScanned !== normalizedExpected) {
        const nowMs = Date.now();
        if (
          lastInvalidRef.current.value !== normalizedScanned ||
          nowMs - lastInvalidRef.current.at > 2500
        ) {
          lastInvalidRef.current = { value: normalizedScanned, at: nowMs };
          setScanError(
            `El QR leído ("${extracted.slice(0, 32)}") no coincide con el QR del taller.`
          );
        }
        return;
      }

      verifyingRef.current = true;
      setScanError('');
      setVerifiedToken(extracted);
      setSubmitting(true);
      try {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(80);
        }
        stopCamera();
        await onVerified(extracted);
      } catch (err) {
        verifyingRef.current = false;
        setSubmitting(false);
        setVerifiedToken('');
        setScanError(
          err instanceof Error ? err.message : 'No se pudo registrar la marcación QR.'
        );
      }
    },
    [expectedToken, onVerified, stopCamera, submitting]
  );

  // Start / restart camera when modal opens, device changes, or user retries
  useEffect(() => {
    let cancelled = false;

    const startCamera = async () => {
      stopCamera();
      setCameraState('starting');
      setCameraError('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError(
          'Este navegador no permite cámara en vivo (requiere HTTPS o permisos). Usa "Tomar foto / subir QR" o "Código manual".'
        );
        return;
      }

      try {
        const videoConstraint: MediaTrackConstraints = selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.setAttribute('playsinline', 'true');
          video.setAttribute('muted', 'true');
          video.muted = true;
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // If autoPlay already started playback or promise interrupted, verify readiness
          }
        }

        if (!cancelled) {
          setCameraState('active');
        }

        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) {
            setDevices(allDevices.filter((d) => d.kind === 'videoinput'));
          }
        } catch {
          // Device enumeration optional
        }
      } catch (err) {
        if (cancelled) return;
        const errName = err instanceof DOMException ? err.name : '';
        let message =
          'No se pudo activar la cámara. Verifica los permisos o usa "Tomar foto / subir QR".';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          message =
            'Permiso de cámara bloqueado. Permite el acceso a la cámara en tu navegador y pulsa "Reintentar cámara", o usa "Tomar foto / subir QR".';
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          message =
            'No se detectó una cámara disponible en este dispositivo. Usa "Tomar foto / subir QR" o "Código manual".';
        } else if (errName === 'NotReadableError') {
          message =
            'La cámara está siendo usada por otra aplicación. Ciérrala y pulsa "Reintentar cámara".';
        }
        setCameraState('error');
        setCameraError(message);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [selectedDeviceId, retryNonce, stopCamera]);

  // Continuous QR frame decoding loop (native BarcodeDetector + jsQR fallback)
  useEffect(() => {
    if (cameraState !== 'active' || verifiedToken) return;

    let busy = false;
    const timerId = window.setInterval(async () => {
      const video = videoRef.current;
      if (!video || verifyingRef.current || busy) return;
      if (video.readyState < video.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
        return;
      }

      busy = true;
      try {
        if (detectorRef.current) {
          try {
            const found = await detectorRef.current.detect(video);
            const match = found.find((item) => item.rawValue && item.rawValue.trim().length > 0);
            if (match?.rawValue) {
              await handleDecodedValue(match.rawValue);
              return;
            }
          } catch {
            // Fall through to jsQR
          }
        }

        if (!canvasRef.current) {
          canvasRef.current = document.createElement('canvas');
        }
        const canvas = canvasRef.current;
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
        const targetW = Math.max(1, Math.round(video.videoWidth * scale));
        const targetH = Math.max(1, Math.round(video.videoHeight * scale));

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, targetW, targetH);
        const decoded = decodeImageDataWithJsQr(ctx, targetW, targetH);
        if (decoded) {
          await handleDecodedValue(decoded);
        }
      } finally {
        busy = false;
      }
    }, 120);

    return () => window.clearInterval(timerId);
  }, [cameraState, handleDecodedValue, verifiedToken]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError('');
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        bitmap.close();
        setScanError('No se pudo procesar la imagen seleccionada.');
        return;
      }
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close();

      let decoded: string | null = null;
      if (detectorRef.current) {
        try {
          const found = await detectorRef.current.detect(canvas);
          decoded = found.find((f) => f.rawValue)?.rawValue || null;
        } catch {
          decoded = null;
        }
      }
      if (!decoded) {
        decoded = decodeImageDataWithJsQr(ctx, w, h);
      }

      if (!decoded) {
        setScanError(
          'No se detectó un código QR legible en la imagen. Acerca más la cámara al QR e intenta de nuevo.'
        );
        return;
      }
      await handleDecodedValue(decoded);
    } catch {
      setScanError('No se pudo leer la foto seleccionada. Intenta con otra toma más nítida.');
    }
  };

  const handleSwitchCamera = () => {
    if (devices.length < 2) return;
    const currentIdx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
    const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % devices.length;
    setSelectedDeviceId(devices[nextIdx].deviceId);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await handleDecodedValue(manualCode);
  };

  return (
    <div
      className="fixed inset-0 z-30 bg-light-scrim/60 flex items-end sm:items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-qr-title"
    >
      <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md max-h-[92vh] overflow-y-auto">
        <header className="flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 id="modal-qr-title" className="font-headline text-headline-md text-light-on-surface">
              {action === 'SALIDA' ? 'Escanear QR — Salida' : 'Escanear QR — Entrada'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Apunta la cámara al QR impreso en el taller
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Cerrar escáner"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </header>

        {/* Live Camera Viewfinder (video is never display:none so mobile browsers always start stream) */}
        <div className="relative w-full aspect-square max-h-[320px] rounded-md overflow-hidden bg-light-surface-container-high border border-light-outline-variant flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover transition-opacity duration-150 ${
              cameraState === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {cameraState === 'active' && !verifiedToken && (
            <>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-52 h-52 rounded-lg border-2 border-light-primary/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.34)] relative">
                  <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-4 border-l-4 border-white rounded-tl" />
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-4 border-r-4 border-white rounded-tr" />
                  <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-4 border-l-4 border-white rounded-bl" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-4 border-r-4 border-white rounded-br" />
                </div>
              </div>
              <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded bg-light-scrim/70 text-white font-body text-label-sm whitespace-nowrap">
                Cámara activa • Buscando QR...
              </span>
            </>
          )}

          {devices.length > 1 && cameraState === 'active' && !verifiedToken && (
            <button
              type="button"
              onClick={handleSwitchCamera}
              aria-label="Cambiar cámara"
              className="absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-light-scrim/70 text-white font-body text-label-sm hover:bg-light-scrim/90"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                cameraswitch
              </span>
              <span>Cambiar</span>
            </button>
          )}

          {cameraState === 'starting' && !verifiedToken && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-gutter-md text-center bg-light-surface-container-high">
              <div className="w-8 h-8 rounded-full border-3 border-light-outline-variant border-t-light-primary animate-spin" />
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Activando cámara...
              </p>
            </div>
          )}

          {cameraState === 'error' && !verifiedToken && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-gutter-md text-center bg-light-surface-container-high">
              <span className="material-symbols-outlined text-[42px] text-light-on-surface-variant" aria-hidden="true">
                videocam_off
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {cameraError}
              </p>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  refresh
                </span>
                <span>Reintentar cámara</span>
              </button>
            </div>
          )}

          {verifiedToken && (
            <div className="absolute inset-0 bg-success/90 text-on-success flex flex-col items-center justify-center gap-2 p-gutter-md text-center">
              <span className="material-symbols-outlined text-[48px]" aria-hidden="true">
                check_circle
              </span>
              <p className="font-headline text-title-lg">QR verificado</p>
              <p className="font-mono text-mono-sm">{verifiedToken}</p>
              <p className="font-body text-body-sm">
                {submitting ? 'Registrando marcación...' : 'Completado'}
              </p>
            </div>
          )}
        </div>

        {scanError && (
          <p className="rounded bg-light-error-container/50 border border-light-error/30 px-3 py-2 font-body text-body-sm text-light-error">
            {scanError}
          </p>
        )}

        {/* Secondary capture & manual fallback actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleImageUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={submitting}
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
              photo_camera
            </span>
            <span>Tomar foto / subir QR</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => setManualOpen((prev) => !prev)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              keyboard
            </span>
            <span>Código manual</span>
          </button>
        </div>

        {manualOpen && (
          <form
            onSubmit={handleManualSubmit}
            className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-sm flex flex-col gap-2"
          >
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Código del QR impreso en el taller
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Ej. TOKEN-MC-2026-8941"
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm uppercase"
                />
                <button
                  type="submit"
                  disabled={submitting || !manualCode.trim()}
                  className="px-3 py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container disabled:opacity-50 whitespace-nowrap"
                >
                  Validar
                </button>
              </div>
            </label>
          </form>
        )}
      </div>
    </div>
  );
}
