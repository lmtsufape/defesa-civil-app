import { Vistoria, StatusVistoria } from '@/domain/entities';
import './VistoriaCard.css';

export interface VistoriaCardProps {
  vistoria: Vistoria;
  onContinuar?: (vistoria: Vistoria) => void;
  onVerDetalhes?: (vistoria: Vistoria) => void;
  /**
   * Vistoria de outro agente, na lista do administrador: mostra o autor e só
   * abre o documento ("Homologar" quando já foi assinada).
   */
  deOutroAgente?: boolean;
}

const LABEL_STATUS: Record<StatusVistoria, string> = {
  [StatusVistoria.PENDENTE]: 'Pendente',
  [StatusVistoria.ENVIADA]: 'A assinar',
  [StatusVistoria.ASSINADA]: 'Assinada',
  [StatusVistoria.HOMOLOGADA]: 'Homologada',
};

/** Botão do card: classe de estilo e texto. */
const acaoDoCard = (status: StatusVistoria, deOutroAgente: boolean) => {
  if (deOutroAgente) {
    return status === StatusVistoria.ASSINADA
      ? { estilo: 'assinar', texto: 'Homologar' }
      : { estilo: 'detalhes', texto: 'Ver detalhes' };
  }
  if (status === StatusVistoria.PENDENTE) return { estilo: 'continuar', texto: 'Continuar' };
  if (status === StatusVistoria.ENVIADA) return { estilo: 'assinar', texto: 'Assinar' };
  return { estilo: 'detalhes', texto: 'Ver detalhes' };
};

const VistoriaCard = ({
  vistoria,
  onContinuar,
  onVerDetalhes,
  deOutroAgente = false,
}: VistoriaCardProps) => {
  // Só a vistoria da fila abre direto no formulário; as do servidor abrem o
  // documento, que tem os botões de corrigir, assinar ou homologar.
  const naFila = !deOutroAgente && vistoria.status === StatusVistoria.PENDENTE;
  const acao = acaoDoCard(vistoria.status, deOutroAgente);

  const handleAcaoClick = () => {
    if (naFila) {
      onContinuar?.(vistoria);
    } else {
      onVerDetalhes?.(vistoria);
    }
  };

  return (
    <article className="vistoria-card">
      <header className="vistoria-card__header">
        <h3 className="vistoria-card__nome">{vistoria.nomeSolicitante}</h3>
        <p className="vistoria-card__endereco">{vistoria.endereco}</p>
        {deOutroAgente && (
          <p className="vistoria-card__autor">
            Vistoriador: {vistoria.agenteResponsavelNome || 'não informado'}
          </p>
        )}
        {vistoria.falhaEnvio && (
          <p
            className={`vistoria-card__falha vistoria-card__falha--${vistoria.falhaEnvio.tipo}`}
            role="status"
          >
            {vistoria.falhaEnvio.tipo === 'recusado'
              ? 'Recusada pelo servidor. Corrija e toque em sincronizar.'
              : 'Falha ao enviar. Nova tentativa automática.'}{' '}
            <span className="vistoria-card__falha-detalhe">({vistoria.falhaEnvio.mensagem})</span>
          </p>
        )}
      </header>

      <footer className="vistoria-card__footer">
        <span className={`vistoria-card__status vistoria-card__status--${vistoria.status.toLowerCase()}`}>
          <span className="vistoria-card__status-dot" aria-hidden="true" />
          {LABEL_STATUS[vistoria.status]}
        </span>

        {vistoria.protocolo && (
          <span className="vistoria-card__protocolo">prot. {vistoria.protocolo}</span>
        )}

        <button
          type="button"
          className={`vistoria-card__acao vistoria-card__acao--${acao.estilo}`}
          onClick={handleAcaoClick}
        >
          {acao.texto}
          <span className="vistoria-card__seta" aria-hidden="true">{'>'}</span>
        </button>
      </footer>
    </article>
  );
};

export default VistoriaCard;
