import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IonApp } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { vi } from 'vitest';
import { Usuario } from '@/domain/entities';
import { AuthContext, AuthContextValue } from '@/store/authContext';
import Perfil from './Perfil';

const usuario = (extra: Partial<Usuario> = {}): Usuario => ({
  id: '2',
  nome: 'Rita Vistoriadora',
  email: 'rita@dc.gov.br',
  perfil: 'vistoriador',
  deveTrocarSenha: false,
  ...extra,
});

const abrir = (u: Usuario, trocarSenha = vi.fn()) => {
  render(
    <IonApp>
      <IonReactRouter>
        <AuthContext.Provider value={{ usuario: u, trocarSenha } as unknown as AuthContextValue}>
          <Perfil />
        </AuthContext.Provider>
      </IonReactRouter>
    </IonApp>
  );
  return { trocarSenha };
};

describe('Perfil', () => {
  it('mostra os dados e, para o vistoriador, não oferece a gestão de usuários', () => {
    abrir(usuario());

    expect(screen.getByRole('heading', { name: 'Rita Vistoriadora' })).toBeInTheDocument();
    expect(screen.getByText('rita@dc.gov.br')).toBeInTheDocument();
    expect(screen.getByText('Vistoriador')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gerenciar usuários' })).not.toBeInTheDocument();
  });

  it('o administrador tem o acesso à gestão de usuários', () => {
    abrir(usuario({ perfil: 'administrador' }));

    expect(screen.getByRole('button', { name: 'Gerenciar usuários' })).toBeInTheDocument();
  });

  it('troca a senha e limpa o formulário', async () => {
    const { trocarSenha } = abrir(usuario(), vi.fn().mockResolvedValue(undefined));

    fireEvent.change(screen.getByLabelText('Senha atual'), { target: { value: 'antiga123' } });
    fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: 'novasenha123' } });
    fireEvent.change(screen.getByLabelText('Confirme a nova senha'), { target: { value: 'novasenha123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    await waitFor(() =>
      expect(trocarSenha).toHaveBeenCalledWith({
        senhaAtual: 'antiga123',
        novaSenha: 'novasenha123',
        confirmacao: 'novasenha123',
      })
    );
    await waitFor(() => expect(screen.getByLabelText('Senha atual')).toHaveValue(''));
  });

  it('mostra o motivo quando a senha atual está errada', async () => {
    abrir(
      usuario(),
      vi.fn().mockRejectedValue({
        message: 'x',
        status: 422,
        errors: { senha_atual: ['A senha atual está incorreta.'] },
      })
    );

    fireEvent.change(screen.getByLabelText('Senha atual'), { target: { value: 'errada12' } });
    fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: 'novasenha123' } });
    fireEvent.change(screen.getByLabelText('Confirme a nova senha'), { target: { value: 'novasenha123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    expect(await screen.findByText('A senha atual está incorreta.')).toBeInTheDocument();
  });
});
