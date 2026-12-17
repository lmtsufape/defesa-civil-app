import React, { useEffect, useState } from 'react';
import { urlParaBase64 } from '@/utils/imagemRemota';

interface PdfPhotoProps {
  url: string;
  label: string;
}

/**
 * Foto do PDF carregada via `fetch` (com cabeçalhos de dev) e exibida como base64.
 * Evita que o `<img>` receba a página de aviso do ngrok no celular, para casos de testes usando o ngrok
 */
export const PdfPhoto: React.FC<PdfPhotoProps> = ({ url, label }) => {
  const precisaCarregar = !url.startsWith('data:') && !url.startsWith('blob:');
  const [src, setSrc] = useState<string | null>(precisaCarregar ? null : url);

  useEffect(() => {
    if (!precisaCarregar) {
      setSrc(url);
      return;
    }
    let cancelado = false;
    setSrc(null);
    urlParaBase64(url).then((base64) => {
      // Se a conversão falhar, tenta a URL original como último recurso
      if (!cancelado) setSrc(base64 ?? url);
    });
    return () => {
      cancelado = true;
    };
  }, [url, precisaCarregar]);

  return (
    <div className="pdf-photo-item">
      {src ? <img src={src} alt={label} className="pdf-photo-img" /> : <div className="pdf-photo-img" />}
      <span className="pdf-photo-label">{label}</span>
    </div>
  );
};
