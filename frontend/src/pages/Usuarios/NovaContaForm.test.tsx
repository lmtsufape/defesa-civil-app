import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import NovaContaForm from './NovaContaForm';

const preencher = (nome: string, email: string, senha: string) => {
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: nome } });
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Senha temporária'), { target: { value: senha } });
};

describe('NovaContaForm', () => {
  it('cadastra como vistoriador por padrão, sem espaços sobrando', () => {
    const onCadastrar = vi.fn();
    render(<NovaContaForm onCadastrar={onCadastrar} />);

    preencher(' Rita Souza ', ' rita@dc.gov.br ', 'temporaria1');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(onCadastrar).toHaveBeenCalledWith({
      nome: 'Rita Souza',
      email: 'rita@dc.gov.br',
      senha: 'temporaria1',
      perfil: 'vistoriador',
    });
  });

  it('pode cadastrar outro administrador', () => {
    const onCadastrar = vi.fn();
    render(<NovaContaForm onCadastrar={onCadastrar} />);

    preencher('Ana', 'ana@dc.gov.br', 'temporaria1');
    fireEvent.click(screen.getByLabelText('Administrador'));
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(onCadastrar).toHaveBeenCalledWith(expect.objectContaining({ perfil: 'administrador' }));
  });

  it('confere os campos antes de enviar', () => {
    const onCadastrar = vi.fn();
    render(<NovaContaForm onCadastrar={onCadastrar} />);

    preencher('', 'rita@', 'curta');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(screen.getByText('Informe o nome.')).toBeInTheDocument();
    expect(screen.getByText('O e-mail informado não é válido.')).toBeInTheDocument();
    expect(screen.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeInTheDocument();
    expect(onCadastrar).not.toHaveBeenCalled();
  });

  it('mostra o erro que o servidor devolveu', () => {
    render(<NovaContaForm onCadastrar={vi.fn()} erros={{ email: 'Já existe uma conta com este e-mail.' }} />);

    expect(screen.getByText('Já existe uma conta com este e-mail.')).toBeInTheDocument();
  });
});
