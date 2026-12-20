import { useEffect, useRef, useState } from 'react';
import { CameraIcon } from './icons';

export const MAX_PHOTO_MB = 25;
export const MAX_PHOTO_BYTES = MAX_PHOTO_MB * 1024 * 1024;

/** Downscale any image source to a ≤720px JPEG data URL (keeps storage light). */
function toDataUrl(src: HTMLImageElement | HTMLVideoElement, w: number, h: number, maxDim = 720): string {
  const scale = Math.min(1, maxDim / w);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

/**
 * Validate + compress an uploaded photo file (accepts up to 25MB, then
 * downscales so storage stays light). Rejects with Error('size') above
 * the limit and Error('type') for non-image files.
 */
export function compressImageFile(file: File, maxDim = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('type')); return; }
    if (file.size > MAX_PHOTO_BYTES) { reject(new Error('size')); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode'));
      img.onload = () => {
        const url = toDataUrl(img, img.naturalWidth, img.naturalHeight, maxDim);
        if (url) resolve(url); else reject(new Error('decode'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const photoErrorMessage = (e: unknown): string =>
  e instanceof Error && e.message === 'size'
    ? `حجم الصورة يتجاوز ${MAX_PHOTO_MB}MB — اختر صورة أصغر`
    : e instanceof Error && e.message === 'type'
      ? 'يرجى اختيار ملف صورة'
      : 'تعذّرت قراءة الصورة — اختر صورة أخرى';

/**
 * In-app camera capture (getUserMedia) + explicit «رفع صورة من الجهاز»
 * upload (up to 25MB, compressed before saving). Camera failures degrade
 * gracefully to the upload path.
 */
export function CameraModal({
  onClose, onCapture, title = 'صورة الزبون',
}: {
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
  title?: string;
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

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const url = toDataUrl(v, v.videoWidth, v.videoHeight);
    if (url) onCapture(url);
  };

  const fromFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      onCapture(await compressImageFile(file));
    } catch (e) {
      alert(photoErrorMessage(e));
    }
  };

  return (
    <div className="modal-backdrop no-print" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            <p className="modal-sub">وجّه الكاميرا واضغط «التقاط» — أو ارفع صورة جاهزة من الجهاز (حتى {MAX_PHOTO_MB}MB)</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        <div className="modal-body">
          {error ? (
            <div className="cam-error">
              <CameraIcon size={44} />
              <p>الكاميرا غير متاحة على هذا الجهاز أو تم رفض الإذن — ارفع صورة من الجهاز بدلاً.</p>
            </div>
          ) : (
            <video ref={videoRef} className={ready ? 'cam-video ready' : 'cam-video'} playsInline muted autoPlay />
          )}
          {!error && !ready && <p className="sub" style={{ textAlign: 'center', marginTop: 8 }}>جاري تشغيل الكاميرا…</p>}
          <input
            ref={fileRef} type="file" accept="image/*" hidden
            onChange={(e) => { void fromFile(e.target.files?.[0]); e.target.value = ''; }}
          />
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-outline" onClick={onClose}>إلغاء</button>
          <button type="button" className="btn btn-outline" onClick={() => fileRef.current?.click()}>
            رفع صورة من الجهاز
          </button>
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
