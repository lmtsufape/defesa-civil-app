import React from 'react';

/**
 * Logo da Defesa Civil em preto e branco, bem claro, centralizado atrás do
 * conteúdo da folha. É um `<img>` real (e não `background`/`filter` no CSS)
 * para sair igual no PDF exportado pelo html2canvas.
 */
export const PdfMarcaDagua: React.FC = () => (
  <img
    src="/logo-defesa-civil-marca-dagua.png"
    alt=""
    aria-hidden="true"
    className="pdf-marca-dagua"
  />
);
