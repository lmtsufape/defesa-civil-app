import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import AssinaturaModal from './AssinaturaModal';

const abrir = (extra: Partial<Parameters<typeof AssinaturaModal>[0]> = {}) => {
  const onConfirmar = vi.fn();
  render(
    <AssinaturaModal
      isOpen
      protocolo="2026/00042"
      titular="Maria da Silva"
      endereco="Rua A, 1. Centro"
      grauRisco="R3 Alto"
      onConfirmar={onConfirmar}
      onCancelar={vi.fn()}
      {...extra}
    />
  );
  return { onConfirmar };
};

describe('AssinaturaModal', () => {
  it('mostra o que vai ser assinado e avisa que depois não dá para alterar', () => {
    abrir();

    expect(screen.getByRole('heading')).toHaveTextContent('Assinar vistoria 2026/00042');
    expect(screen.getByText('Maria da Silva')).toBeInTheDocument();
    expect(screen.getByText('R3 Alto')).toBeInTheDocument();
    expect(screen.getByText(/não pode mais ser alterada/)).toBeInTheDocument();
  });

  it('só confirma com a senha preenchida', () => {
    const { onConfirmar } = abrir();
    const confirmar = screen.getByRole('button', { name: 'Confirmar assinatura' });

    expect(confirmar).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Sua senha'), { target: { value: 'segredo123' } });
    fireEvent.click(confirmar);

    expect(onConfirmar).toHaveBeenCalledWith('segredo123');
  });

  it('Enter no campo de senha também confirma', () => {
    const { onConfirmar } = abrir();
    const senha = screen.getByLabelText('Sua senha');

    fireEvent.change(senha, { target: { value: 'segredo123' } });
    fireEvent.submit(senha);

    expect(onConfirmar).toHaveBeenCalledWith('segredo123');
  });

  it('mostra o motivo da falha (ex: senha incorreta)', () => {
    abrir({ erro: 'Senha incorreta. Não foi possível confirmar a assinatura.' });

    expect(screen.getByText('Senha incorreta. Não foi possível confirmar a assinatura.')).toBeInTheDocument();
  });
});

describe('AssinaturaModal — homologação', () => {
  it('mostra quem fez a vistoria e confirma como homologação', () => {
    const { onConfirmar } = abrir({ modo: 'homologar', autorNome: 'Paulo Agente' });

    expect(screen.getByRole('heading')).toHaveTextContent('Homologar vistoria 2026/00042');
    expect(screen.getByText('Paulo Agente')).toBeInTheDocument();
    expect(screen.getByText(/Não pode ser desfeita/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Sua senha'), { target: { value: 'senhaadmin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar homologação' }));
    expect(onConfirmar).toHaveBeenCalledWith('senhaadmin');
  });
});
