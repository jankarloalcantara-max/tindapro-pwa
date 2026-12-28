import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
  onScan: (code: string) => void;
  onClose: () => void;
}

export function BarcodeScannerModal({ onScan, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const handledRef = useRef(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');

  useEffect(() => {
    let active = true;
    const reader = new BrowserMultiFormatReader();

    async function start() {
      if (!videoRef.current) return;
      try {
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoRef.current,
          (result) => {
            if (!active || handledRef.current) return;
            const text = result?.getText().trim();
            if (text) {
              handledRef.current = true;
              controlsRef.current?.stop();
              onScan(text);
            }
          },
        );
        if (!active) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
      } catch {
        if (active) {
          setError('Camera unavailable or permission denied. Enter the barcode below.');
        }
      }
    }

    void start();

    return () => {
      active = false;
      try {
        controlsRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onScan]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Scan Barcode</h2>
          <button className="icon-btn icon-btn-dark" onClick={onClose} aria-label="Close">
            <X size={22} />
          </button>
        </div>

        <div className="scanner-box">
          <video ref={videoRef} playsInline muted autoPlay />
          <div className="scanner-frame" />
        </div>

        {error && (
          <p className="text-danger" style={{ fontSize: 13, marginTop: 0 }}>
            {error}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) onScan(manual.trim());
          }}
          className="row"
        >
          <input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="Or type barcode manually..."
          />
          <button type="submit" className="btn btn-primary" disabled={!manual.trim()}>
            Use
          </button>
        </form>
      </div>
    </div>
  );
}
