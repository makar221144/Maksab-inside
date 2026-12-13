import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrImage({ value, size = 180 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string>('');
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => { if (live) setSrc(url); })
      .catch(() => { if (live) setSrc(''); });
    return () => { live = false; };
  }, [value, size]);
  if (!src) return <div className="qr-placeholder" style={{ width: size, height: size }}>…</div>;
  return <img src={src} alt="QR Code" width={size} height={size} className="qr-img" />;
}
