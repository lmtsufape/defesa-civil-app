import React, { useEffect, useState } from 'react';

interface PdfQrCodeProps {
  /** Endereço codificado no QR (conferência pública da vistoria). */
  url: string;
}

/**
 * QR code como `<img>` (data URL), para sair igual no PDF exportado pelo
 * html2canvas. A biblioteca só é baixada quando há uma vistoria assinada.
 */
export const PdfQrCode: React.FC<PdfQrCodeProps> = ({ url }) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    import('qrcode')
      .then((qrcode) => qrcode.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: 'M' }))
      .then((dataUrl) => {
        if (ativo) setSrc(dataUrl);
      })
      .catch((e) => console.warn('Não foi possível gerar o QR code de validação.', e));
    return () => {
      ativo = false;
    };
  }, [url]);

  // Reserva o espaço enquanto gera: a folha não muda de tamanho.
  return src ? (
    <img className="pdf-qr" src={src} alt="QR code para conferir a autenticidade" />
  ) : (
    <div className="pdf-qr" aria-hidden="true" />
  );
};
