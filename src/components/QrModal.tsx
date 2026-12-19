import { Badge, Modal } from './ui';
import { QrImage } from './QrCode';
import { fmtDate } from '../lib/utils';

export interface QrPayload {
  kind: 'job' | 'form';
  code: string;
  title: string;
  subtitle: string;
  meta: string;
  date: string;
  locationUrl?: string;
}

export function qrText(p: QrPayload): string {
  // Job QR encodes a deep link: scanning it opens the app straight
  // on the printable job sheet (see the #job= handler in App.tsx).
  if (p.kind === 'job' && typeof window !== 'undefined') {
    return `${window.location.origin}${window.location.pathname}#job=${encodeURIComponent(p.code)}`;
  }
  return [
    'MAKSAB-INTERNAL',
    p.kind.toUpperCase(),
    p.code,
    p.title,
    p.subtitle,
    p.locationUrl ?? '',
  ].filter(Boolean).join(' | ');
}

export function QrModal({ payload, onClose, onPrint }: {
  payload: QrPayload;
  onClose: () => void;
  onPrint: (p: QrPayload) => void;
}) {
  return (
    <Modal title={payload.kind === 'job' ? 'باركود الوظيفة' : 'باركود الاستمارة'} onClose={onClose}>
      <div className="qr-card">
        <div style={{ marginBottom: 6 }}>
          <Badge tone={payload.kind === 'job' ? 'blue' : 'violet'}>
            {payload.kind === 'job' ? 'وظيفة' : 'استمارة'} — {payload.code}
          </Badge>
        </div>
        <QrImage value={qrText(payload)} size={210} />
        <div className="qr-code-big" style={{ marginTop: 10 }}>{payload.code}</div>
        <h3 style={{ marginTop: 4 }}>{payload.title}</h3>
        <p>{payload.subtitle}</p>
        <p className="sub">{payload.meta}</p>
        <p className="sub">التاريخ: {fmtDate(payload.date)}</p>
        <div className="form-actions" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary" onClick={() => onPrint(payload)}>طباعة البطاقة</button>
          <button type="button" className="btn" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    </Modal>
  );
}
