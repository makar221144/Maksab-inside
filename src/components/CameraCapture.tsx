import { useEffect, useRef, useState } from 'react';
import { CameraIcon } from './icons';

/**
 * In-app camera capture (getUserMedia). Opens a live preview; tapping
 * «التقاط» grabs the current frame, compresses it to a ≤720px JPEG data URL
 * and hands it back. If the camera is unavailable/denied (insecure context,
 * no device, permission refused), a graceful fallback offers the device
 * file picker with capture="environment" (still opens the camera app on
 * mobile browsers).
 */
export function CameraModal({
  onClose, onCapture,
}: {
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let live = true;
    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (!live) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => undefined);
          if (live && v.videoWidth > 0) setReady(true);
        }
      } catch {
        if (live) setError(true);
      }
    };
    void start();
    return () => {
      live = false;
      stop();
    };
  }, []);

  const toDataUrl = (src: HTMLImageElement | HTMLVideoElement, w: number, h: number): string => {
    const scale = Math.min(1, 720 / w);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  };

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const url = toDataUrl(v, v.videoWidth, v.videoHeight);
    if (url) onCapture(url);
  };

  const fromFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const url = toDataUrl(img, img.naturalWidth, img.naturalHeight);
        if (url) onCapture(url);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="modal-backdrop no-print" role="dialog" aria-modal="true" aria-label="تصوير الزبون" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h3>تصوير الزبون</h3>
            <p className="modal-sub">وجّه الكاميرا واضغط «التقاط» — الصورة تنضاف للاستمارة مباشرة</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        <div className="modal-body">
          {error ? (
            <div className="cam-error">
              <CameraIcon size={44} />
              <p>الكاميرا غير متاحة على هذا الجهاز أو تم رفض الإذن.</p>
              <button type="button" className="btn btn-outline" onClick={() => fileRef.current?.click()}>
                اختر صورة من الجهاز بدلاً
              </button>
              <input
                ref={fileRef} type="file" accept="image/*" capture="environment" hidden
                onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ''; }}
              />
            </div>
          ) : (
            <video ref={videoRef} className={ready ? 'cam-video ready' : 'cam-video'} playsInline muted autoPlay />
          )}
          {!error && !ready && <p className="sub" style={{ textAlign: 'center', marginTop: 8 }}>جاري تشغيل الكاميرا…</p>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-outline" onClick={onClose}>إلغاء</button>
          {!error && (
            <button type="button" className="btn btn-gold" onClick={capture} disabled={!ready}>
              <CameraIcon size={17} /> التقاط الصورة
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
