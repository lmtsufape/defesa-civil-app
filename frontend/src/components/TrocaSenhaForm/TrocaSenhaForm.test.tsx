import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import TrocaSenhaForm from './TrocaSenhaForm';

const preencher = (atual: string, nova: string, confirmacao: string) => {
  fireEvent.change(screen.getByLabelText('Senha temporária'), { target: { value: atual } });
  fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: nova } });
  fireEvent.change(screen.getByLabelText('Confirme a nova senha'), { target: { value: confirmacao } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
};

const abrir = (erros = {}) => {
  const onTrocar = vi.fn();
  render(<TrocaSenhaForm rotuloSenhaAtual="Senha temporária" textoBotao="Salvar" erros={erros} onTrocar={onTrocar} />);
  return { onTrocar };
};

describe('TrocaSenhaForm', () => {
  it('envia quando a nova senha é válida e confirmada', () => {
    const { onTrocar } = abrir();

    preencher('temporaria1', 'minhasenha123', 'minhasenha123');

    expect(onTrocar).toHaveBeenCalledWith({
      senhaAtual: 'temporaria1',
      novaSenha: 'minhasenha123',
      confirmacao: 'minhasenha123',
    });
  });

  it('confere tamanho, confirmação e senha repetida antes de enviar', () => {
    const { onTrocar } = abrir();

    preencher('temporaria1', 'curta', 'outra');
    expect(screen.getByText('A nova senha precisa ter pelo menos 8 caracteres.')).toBeInTheDocument();
    expect(screen.getByText('A confirmação não confere com a nova senha.')).toBeInTheDocument();

    preencher('temporaria1', 'temporaria1', 'temporaria1');
    expect(screen.getByText('A nova senha precisa ser diferente da atual.')).toBeInTheDocument();

    expect(onTrocar).not.toHaveBeenCalled();
  });

  it('mostra os erros que o servidor devolveu', () => {
    abrir({ senhaAtual: 'A senha atual está incorreta.', geral: 'Sem conexão.' });

    expect(screen.getByText('A senha atual está incorreta.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Sem conexão.');
  });
});
