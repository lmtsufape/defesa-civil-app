import React from 'react';
import { SituacaoVistoria, StatusVistoria } from '@/domain/entities';
import { formatarDataHora } from '@/utils/formatters';

export interface SituacaoBannerProps {
  situacao: SituacaoVistoria | null;
  /** Vistoria de quem está vendo (padrão) ou de outro agente (administrador). */
  ehDono?: boolean;
  /** O administrador pode homologar esta vistoria agora. */
  podeHomologar?: boolean;
}

/**
 * Faixa no topo da tela do documento (fora da folha do PDF): diz em que pé
 * está a vistoria e o que falta (a assinatura do agente ou a homologação).
 */
export const SituacaoBanner: React.FC<SituacaoBannerProps> = ({ situacao, ehDono = true, podeHomologar = false }) => {
  if (!situacao) return null;
  const { status, autenticidade } = situacao;

  if (status === StatusVistoria.PENDENTE) {
    return (
      <div className="situacao-banner situacao-banner--pendente" role="status">
        Aguardando envio. A assinatura fica disponível quando a vistoria chegar ao servidor.
      </div>
    );
  }
  if (status === StatusVistoria.ENVIADA) {
    return (
      <div className="situacao-banner situacao-banner--assinar" role="status">
        {ehDono ? (
          <>
            <strong>Falta sua assinatura.</strong> Confira o documento e toque em “Assinar”.
          </>
        ) : (
          <>
            <strong>Aguardando a assinatura</strong> de {situacao.autorNome || 'quem fez a vistoria'}.
          </>
        )}
      </div>
    );
  }

  const analista = autenticidade?.assinaturas.find((a) => a.papel === 'analista_tecnico');
  const chefia = autenticidade?.assinaturas.find((a) => a.papel === 'chefia_gerente');
  return (
    <div className="situacao-banner situacao-banner--assinada" role="status">
      <strong>{status === StatusVistoria.HOMOLOGADA ? '✔ Homologada' : '✔ Assinada'}</strong>
      {analista && (
        <span>
          {' '}por {analista.nomeAssinante} em {formatarDataHora(analista.assinadoEm)}
        </span>
      )}
      {chefia && <span> · homologada por {chefia.nomeAssinante}</span>}
      {podeHomologar && (
        <span className="situacao-banner__falta">
          <strong>Falta a homologação.</strong> Confira o documento e toque em “Homologar”.
        </span>
      )}
      {autenticidade && (
        <span className="situacao-banner__codigo">Código {autenticidade.codigoVerificador}</span>
      )}
    </div>
  );
};
