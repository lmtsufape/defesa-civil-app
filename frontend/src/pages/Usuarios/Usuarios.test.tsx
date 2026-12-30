import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IonApp } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { vi } from 'vitest';
import { ContaUsuario } from '@/domain/entities';
import { AuthContext, AuthContextValue } from '@/store/authContext';

const state = vi.hoisted(() => ({
  listar: vi.fn(),
  cadastrar: vi.fn(),
  desativar: vi.fn(),
  reativar: vi.fn(),
  redefinirSenha: vi.fn(),
}));

vi.mock('@/services', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/services')>();
  return {
    ...original,
    usuarioService: {
      listar: state.listar,
      cadastrar: state.cadastrar,
      desativar: state.desativar,
      reativar: state.reativar,
      redefinirSenha: state.redefinirSenha,
    },
  };
});

const { default: Usuarios } = await import('./Usuarios');

const conta = (extra: Partial<ContaUsuario>): ContaUsuario => ({
  id: '1',
  nome: 'Ana Administradora',
  email: 'ana@dc.gov.br',
  perfil: 'administrador',
  deveTrocarSenha: false,
  ativo: true,
  ...extra,
});

const ANA = conta({});
const RITA = conta({ id: '2', nome: 'Rita Vistoriadora', email: 'rita@dc.gov.br', perfil: 'vistoriador' });

const abrir = () => {
  const auth = { usuario: ANA } as unknown as AuthContextValue;
  render(
    <IonApp>
      <IonReactRouter>
        <AuthContext.Provider value={auth}>
          <Usuarios />
        </AuthContext.Provider>
      </IonReactRouter>
    </IonApp>
  );
};

const cartaoDe = async (nome: string) => (await screen.findByText(nome)).closest('article') as HTMLElement;

beforeEach(() => {
  Object.values(state).forEach((fn) => fn.mockReset());
  state.listar.mockResolvedValue([RITA, ANA]);
});

describe('Usuarios', () => {
  it('lista as contas em ordem de nome, sem ações na própria conta', async () => {
    abrir();

    const ana = await cartaoDe('Ana Administradora');
    expect(within(ana).getByText('(você)')).toBeInTheDocument();
    expect(within(ana).queryByRole('button')).not.toBeInTheDocument();

    const rita = await cartaoDe('Rita Vistoriadora');
    expect(within(rita).getByRole('button', { name: 'Desativar' })).toBeInTheDocument();
    const nomes = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(nomes).toEqual(['Ana Administradora (você)', 'Rita Vistoriadora']);
  });

  it('desativa depois de confirmar e mostra a conta como desativada', async () => {
    state.desativar.mockResolvedValue({ ...RITA, ativo: false });
    abrir();

    fireEvent.click(within(await cartaoDe('Rita Vistoriadora')).getByRole('button', { name: 'Desativar' }));
    expect(screen.getByText('Desativar Rita Vistoriadora?')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(state.desativar).toHaveBeenCalledWith('2'));
    const rita = await cartaoDe('Rita Vistoriadora');
    await waitFor(() => expect(within(rita).getByText('Desativada')).toBeInTheDocument());
    expect(within(rita).getByRole('button', { name: 'Reativar' })).toBeInTheDocument();
  });

  it('redefine a senha só com a senha temporária do tamanho mínimo', async () => {
    state.redefinirSenha.mockResolvedValue({ ...RITA, deveTrocarSenha: true });
    abrir();

    fireEvent.click(within(await cartaoDe('Rita Vistoriadora')).getByRole('button', { name: 'Redefinir senha' }));
    const modal = screen.getByRole('dialog');
    const confirmar = within(modal).getByRole('button', { name: 'Redefinir senha' });
    expect(confirmar).toBeDisabled();

    fireEvent.change(within(modal).getByLabelText('Senha temporária'), { target: { value: 'provisoria1' } });
    fireEvent.click(confirmar);

    await waitFor(() => expect(state.redefinirSenha).toHaveBeenCalledWith('2', 'provisoria1'));
    await waitFor(() => expect(within(screen.getByText('Rita Vistoriadora').closest('article') as HTMLElement).getByText('Senha temporária')).toBeInTheDocument());
  });

  it('mostra no modal o motivo de a ação ter sido recusada', async () => {
    state.desativar.mockRejectedValue({ message: 'Apenas o administrador pode gerenciar usuários.', status: 403 });
    abrir();

    fireEvent.click(within(await cartaoDe('Rita Vistoriadora')).getByRole('button', { name: 'Desativar' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }));

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(
      'Apenas o administrador pode gerenciar usuários.'
    );
  });

  it('sem internet, avisa e deixa tentar de novo', async () => {
    state.listar.mockRejectedValueOnce({ message: 'Falha de conexão', status: 0 });
    abrir();

    expect(await screen.findByText(/Sem conexão/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByText('Rita Vistoriadora')).toBeInTheDocument();
  });

  it('cadastra e acrescenta a conta nova na lista', async () => {
    state.cadastrar.mockResolvedValue(conta({ id: '3', nome: 'Bruno Novo', email: 'bruno@dc.gov.br', perfil: 'vistoriador', deveTrocarSenha: true }));
    abrir();
    await cartaoDe('Rita Vistoriadora');

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Bruno Novo' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'bruno@dc.gov.br' } });
    fireEvent.change(screen.getAllByLabelText('Senha temporária')[0], { target: { value: 'temporaria1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    await waitFor(() =>
      expect(state.cadastrar).toHaveBeenCalledWith({
        nome: 'Bruno Novo',
        email: 'bruno@dc.gov.br',
        senha: 'temporaria1',
        perfil: 'vistoriador',
      })
    );
    expect(await screen.findByText('Bruno Novo')).toBeInTheDocument();
    // O formulário volta vazio para o próximo cadastro.
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue(''));
  });
});
