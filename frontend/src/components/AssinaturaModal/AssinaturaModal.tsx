import { FormEvent, useEffect, useState } from 'react';
import ConfirmModal from '../ConfirmModal';
import Input from '../Input';
import './AssinaturaModal.css';

export interface AssinaturaModalProps {
  isOpen: boolean;
  /** Número oficial da vistoria (pode estar vazio). */
  protocolo: string;
  titular: string;
  endereco: string;
  grauRisco: string;
  isLoading?: boolean;
  /** Motivo da última tentativa ter falhado (ex: senha incorreta). */
  erro?: string;
  /** `homologar`: o administrador confirma a vistoria já assinada por outro agente. */
  modo?: 'assinar' | 'homologar';
  /** Quem assinou, para o texto da homologação. */
  autorNome?: string;
  onConfirmar: (senha: string) => void;
  onCancelar: () => void;
}

const TEXTOS = {
  assinar: {
    titulo: 'Assinar vistoria',
    mensagem: 'Depois de assinar, a vistoria fica lacrada e não pode mais ser alterada; só por retificação.',
    confirmar: 'Confirmar assinatura',
  },
  homologar: {
    titulo: 'Homologar vistoria',
    mensagem: 'A homologação confirma a vistoria assinada e fica registrada no documento. Não pode ser desfeita.',
    confirmar: 'Confirmar homologação',
  },
};

const AssinarIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    <path d="m15 5 3 3" />
  </svg>
);

/**
 * Confirmação da assinatura (ou da homologação, pelo administrador): revê o
 * essencial da vistoria e confirma com a própria senha. Avisa que, depois
 * disso, não dá mais para voltar atrás.
 */
const AssinaturaModal = ({
  isOpen,
  protocolo,
  titular,
  endereco,
  grauRisco,
  isLoading = false,
  erro,
  modo = 'assinar',
  autorNome,
  onConfirmar,
  onCancelar,
}: AssinaturaModalProps) => {
  const [senha, setSenha] = useState('');
  const textos = TEXTOS[modo];

  // A senha não fica guardada entre uma abertura e outra.
  useEffect(() => {
    if (!isOpen) setSenha('');
  }, [isOpen]);

  const confirmar = () => {
    if (senha && !isLoading) onConfirmar(senha);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    confirmar();
  };

  return (
    <ConfirmModal
      isOpen={isOpen}
      title={protocolo ? `${textos.titulo} ${protocolo}` : textos.titulo}
      message={textos.mensagem}
      confirmLabel={textos.confirmar}
      confirmVariant="primary"
      icon={<AssinarIcon />}
      isLoading={isLoading}
      confirmDisabled={!senha}
      onConfirm={confirmar}
      onCancel={onCancelar}
    >
      <form className="assinatura-modal" onSubmit={handleSubmit}>
        <dl className="assinatura-modal__resumo">
          {modo === 'homologar' && (
            <div>
              <dt>Vistoriador</dt>
              <dd>{autorNome || 'Não informado'}</dd>
            </div>
          )}
          <div>
            <dt>Titular</dt>
            <dd>{titular || 'Não informado'}</dd>
          </div>
          <div>
            <dt>Endereço</dt>
            <dd>{endereco || 'Não informado'}</dd>
          </div>
          <div>
            <dt>Grau de risco</dt>
            <dd>{grauRisco || 'Não definido'}</dd>
          </div>
        </dl>

        <Input
          type="password"
          label="Sua senha"
          autoComplete="current-password"
          showPasswordToggle
          size="md"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          error={erro}
          helperText="A localização do aparelho é registrada junto com a assinatura."
          disabled={isLoading}
          autoFocus
        />
      </form>
    </ConfirmModal>
  );
};

export default AssinaturaModal;
