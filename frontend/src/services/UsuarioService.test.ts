import { vi } from 'vitest';

const state = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('../data', () => ({
  isApiError: (e: unknown) => typeof e === 'object' && e !== null && 'status' in e,
  apiClient: { get: state.get, post: state.post },
}));

const { errosCadastroConta, mensagemErroGestao, usuarioService } = await import('./UsuarioService');

const contaApi = (extra: Record<string, unknown> = {}) => ({
  id: 5,
  name: 'Rita',
  email: 'rita@dc.gov.br',
  perfil: 'vistoriador',
  ativo: true,
  deve_trocar_senha: false,
  ...extra,
});

beforeEach(() => {
  state.get.mockReset();
  state.post.mockReset();
});

describe('UsuarioService', () => {
  it('lista as contas com perfil, situação e troca de senha pendente', async () => {
    state.get.mockResolvedValue({ data: [contaApi(), contaApi({ id: 6, ativo: false, deve_trocar_senha: true })] });

    const contas = await usuarioService.listar();

    expect(state.get).toHaveBeenCalledWith('/usuarios', expect.anything());
    expect(contas).toMatchObject([
      { id: '5', nome: 'Rita', ativo: true, deveTrocarSenha: false },
      { id: '6', ativo: false, deveTrocarSenha: true },
    ]);
  });

  it('cadastra com os nomes de campo que o servidor espera', async () => {
    state.post.mockResolvedValue({ usuario: contaApi({ deve_trocar_senha: true }) });

    const conta = await usuarioService.cadastrar({
      nome: 'Rita',
      email: 'rita@dc.gov.br',
      senha: 'temporaria1',
      perfil: 'administrador',
    });

    expect(state.post).toHaveBeenCalledWith('/usuarios', {
      name: 'Rita',
      email: 'rita@dc.gov.br',
      password: 'temporaria1',
      perfil: 'administrador',
    });
    expect(conta.deveTrocarSenha).toBe(true);
  });

  it('desativa, reativa e redefine a senha pela conta', async () => {
    state.post.mockResolvedValue({ usuario: contaApi({ ativo: false }) });

    expect((await usuarioService.desativar('5')).ativo).toBe(false);
    await usuarioService.reativar('5');
    await usuarioService.redefinirSenha('5', 'provisoria1');

    expect(state.post.mock.calls).toEqual([
      ['/usuarios/5/desativar'],
      ['/usuarios/5/reativar'],
      ['/usuarios/5/redefinir-senha', { nova_senha: 'provisoria1' }],
    ]);
  });

  it('resposta sem a conta é erro, não uma conta vazia', async () => {
    state.post.mockResolvedValue({ message: 'ok' });

    await expect(usuarioService.desativar('5')).rejects.toMatchObject({ status: 500 });
  });
});

describe('mensagens da gestão de usuários', () => {
  it('cadastro: erros por campo, sem internet e genérico', () => {
    expect(
      errosCadastroConta({
        message: 'x',
        status: 422,
        errors: { email: ['Já existe uma conta com este e-mail.'], password: ['Curta.'] },
      })
    ).toEqual({ nome: undefined, email: 'Já existe uma conta com este e-mail.', senha: 'Curta.' });
    expect(errosCadastroConta({ message: 'x', status: 0 }).geral).toMatch(/Sem conexão/);
    expect(errosCadastroConta({ message: 'SQLSTATE...', status: 500 }).geral).toBe(
      'Não foi possível cadastrar agora. Tente novamente.'
    );
  });

  it('ações: mostra a recusa do servidor e esconde erro técnico', () => {
    expect(mensagemErroGestao({ message: 'Você não pode desativar a sua própria conta.', status: 403 })).toBe(
      'Você não pode desativar a sua própria conta.'
    );
    expect(
      mensagemErroGestao({ message: 'x', status: 422, errors: { nova_senha: ['A nova senha precisa ter pelo menos 8 caracteres.'] } })
    ).toBe('A nova senha precisa ter pelo menos 8 caracteres.');
    expect(mensagemErroGestao({ message: 'SQLSTATE...', status: 500 })).toBe(
      'Não foi possível concluir agora. Tente novamente.'
    );
  });
});
