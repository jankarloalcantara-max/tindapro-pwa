import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { Check, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
  onScan: (code: string, keepOpen: boolean) => void;
  onClose: () => void;
  allowContinuous?: boolean;
  scannedCount?: number;
  lastScannedLabel?: string;
}

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
    setTimeout(() => void ctx.close(), 150);
  } catch {
    // Ignore audio errors on muted devices
  }
}

export function BarcodeScannerModal({
  onScan,
  onClose,
  allowContinuous = false,
  scannedCount = 0,
  lastScannedLabel = '',
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastReadRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const keepOpenRef = useRef(allowContinuous);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [keepOpen, setKeepOpen] = useState(allowContinuous);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');

  useEffect(() => {
    keepOpenRef.current = keepOpen;
  }, [keepOpen]);

  useEffect(() => {
    let active = true;
    let stopped = false;
    const hints = new Map<DecodeHintType, unknown>();
    hints.set(DecodeHintType.TRY_HARDER, true);
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
      BarcodeFormat.QR_CODE,
    ]);
    const reader = new BrowserMultiFormatReader(hints);

    async function tryDecode(constraints: MediaStreamConstraints): Promise<IScannerControls> {
      return reader.decodeFromConstraints(constraints, videoRef.current!, (result) => {
        if (!active || stopped) return;
        const text = result?.getText().trim();
        if (!text) return;
        const now = Date.now();
        if (lastReadRef.current.code === text && now - lastReadRef.current.at < 1400) {
          return;
        }
        lastReadRef.current = { code: text, at: now };
        playScanBeep();
        navigator.vibrate?.(40);
        if (keepOpenRef.current) {
          onScanRef.current(text, true);
        } else {
          stopped = true;
          controlsRef.current?.stop();
          onScanRef.current(text, false);
        }
      });
    }

    async function start() {
      if (!videoRef.current) return;
      const attempts: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        { video: { facingMode: { ideal: 'environment' } } },
        { video: true },
      ];
      let lastErr: unknown = null;
      for (const constraints of attempts) {
        try {
          const controls = await tryDecode(constraints);
          if (!active || stopped) {
            controls.stop();
            return;
          }
          controlsRef.current = controls;
          return;
        } catch (err) {
          lastErr = err;
          if (!active || stopped) return;
        }
      }
      if (active && lastErr) {
        setError('Camera unavailable or permission denied. Enter the barcode below.');
      }
    }

    void start();

    return () => {
      active = false;
      stopped = true;
      try {
        controlsRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="modal-backdrop modal-top" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Scan Barcode</h2>
          <div className="row">
            {allowContinuous && (
              <button
                type="button"
                className={`chip${keepOpen ? ' active' : ''}`}
                onClick={() => setKeepOpen((v) => !v)}
                style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
              >
                <Volume2 size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                Keep Scanning
              </button>
            )}
            <button className="icon-btn icon-btn-dark" onClick={onClose} aria-label="Close">
              <X size={22} />
            </button>
          </div>
        </div>

        <div className="scanner-box">
          <video ref={videoRef} playsInline muted autoPlay />
          <div className="scanner-frame" />
          <div className="scanner-line" />
          {allowContinuous && (lastScannedLabel || scannedCount > 0) && (
            <div className="scanner-pill">
              {lastScannedLabel ? `${lastScannedLabel} · ` : ''}
              {scannedCount} in cart
            </div>
          )}
        </div>

        {error && (
          <p className="text-danger" style={{ fontSize: 13, marginTop: 0 }}>
            {error}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) {
              playScanBeep();
              onScan(manual.trim(), keepOpen);
              setManual('');
            }
          }}
          className="row"
          style={{ marginBottom: allowContinuous ? 10 : 0 }}
        >
          <input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="Or type barcode manually..."
          />
          <button type="submit" className="btn btn-tonal" disabled={!manual.trim()}>
            {allowContinuous ? 'Add' : 'Use'}
          </button>
        </form>

        {allowContinuous && (
          <button type="button" className="btn btn-primary btn-block" onClick={onClose}>
            <Check size={18} />
            Done Scanning ({scannedCount} in cart)
          </button>
        )}
      </div>
    </div>
  );
}
