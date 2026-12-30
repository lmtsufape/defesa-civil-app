import React from 'react';
import { AssinaturaVistoria, Autenticidade, PapelAssinatura } from '@/domain/entities';
import { formatarDataHora } from '@/utils/formatters';
import { PdfQrCode } from './PdfQrCode';

interface PdfFooterProps {
  analistaTecnico?: string;
  chefiaGerente?: string;
  /** Lacre da vistoria; `null` = ainda não assinada. */
  autenticidade?: Autenticidade | null;
}

const ROTULO: Record<PapelAssinatura, string> = {
  analista_tecnico: 'ANALISTA TÉCNICO',
  chefia_gerente: 'CHEFIA / GERENTE',
};

/** Como no papel: quem assinou fica sobre a linha; o papel, embaixo dela. */
const BlocoAssinatura: React.FC<{ papel: PapelAssinatura; assinatura?: AssinaturaVistoria }> = ({
  papel,
  assinatura,
}) => (
  <div className="pdf-column pdf-assinatura">
    {assinatura ? (
      <>
        <span className="pdf-assinatura__selo">✔ ASSINADO ELETRONICAMENTE</span>
        <span className="pdf-value">{assinatura.nomeAssinante}</span>
        <span className="pdf-assinatura__detalhe">
          {[assinatura.cargo, assinatura.matricula && `Mat. ${assinatura.matricula}`].filter(Boolean).join(' · ')}
        </span>
        <span className="pdf-assinatura__detalhe">{formatarDataHora(assinatura.assinadoEm)}</span>
      </>
    ) : (
      <span className="pdf-assinatura__detalhe">Aguardando homologação</span>
    )}
    <div className="pdf-assinatura__linha" />
    <span className="pdf-label">{ROTULO[papel]}</span>
  </div>
);

export const PdfFooter: React.FC<PdfFooterProps> = ({ analistaTecnico, chefiaGerente, autenticidade }) => {
  if (autenticidade) {
    const doPapel = (papel: PapelAssinatura) => autenticidade.assinaturas.find((a) => a.papel === papel);
    return (
      <footer className="pdf-footer-content" style={{ marginTop: 'auto', paddingBottom: '24px' }}>
        <div className="pdf-grid-2">
          <BlocoAssinatura papel="analista_tecnico" assinatura={doPapel('analista_tecnico')} />
          <BlocoAssinatura papel="chefia_gerente" assinatura={doPapel('chefia_gerente')} />
        </div>
        <div className="pdf-validacao">
          {autenticidade.validacaoUrl && <PdfQrCode url={autenticidade.validacaoUrl} />}
          <div className="pdf-validacao__texto">
            <span className="pdf-label">CÓDIGO VERIFICADOR</span>
            <span className="pdf-validacao__codigo">{autenticidade.codigoVerificador}</span>
            {autenticidade.validacaoUrl && (
              <span className="pdf-assinatura__detalhe">
                Confira a autenticidade em {autenticidade.validacaoUrl}
              </span>
            )}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="pdf-footer-content" style={{ marginTop: 'auto', paddingBottom: '40px' }}>
      <div className="pdf-grid-2">
        <div className="pdf-column" style={{ alignItems: 'center' }}>
          <div style={{ width: '80%', borderBottom: '1px solid #000', marginBottom: '5px' }}></div>
          <span className="pdf-label">ANALISTA TÉCNICO</span>
          <span className="pdf-value">{analistaTecnico || '______________________'}</span>
        </div>
        <div className="pdf-column" style={{ alignItems: 'center' }}>
          <div style={{ width: '80%', borderBottom: '1px solid #000', marginBottom: '5px' }}></div>
          <span className="pdf-label">CHEFIA / GERENTE</span>
          <span className="pdf-value">{chefiaGerente || '______________________'}</span>
        </div>
      </div>
      <p className="pdf-sem-assinatura">Documento não assinado · sem validade oficial</p>
    </footer>
  );
};
