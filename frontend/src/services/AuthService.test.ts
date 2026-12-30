import { vi } from 'vitest';

const state = vi.hoisted(() => ({
  request: vi.fn(),
  put: vi.fn(),
  credencial: null as null | { email: string; passwordHash: string; [k: string]: unknown },
  limparCredencial: vi.fn(),
  salvarCredencial: vi.fn(),
  sessaoSalva: null as null | { token: string; usuario: Record<string, unknown> },
}));

vi.mock('../data', () => ({
  isApiError: (e: unknown) => typeof e === 'object' && e !== null && 'status' in e,
  apiClient: { request: state.request, put: state.put },
  setCachedToken: vi.fn(),
  authOfflineStore: {
    ler: async () => state.credencial ?? undefined,
    limpar: state.limparCredencial,
    salvar: state.salvarCredencial,
  },
  sessaoStore: {
    ler: async () => state.sessaoSalva,
    salvar: async (s: { token: string; usuario: Record<string, unknown> }) => {
      state.sessaoSalva = s;
    },
    limpar: async () => {
      state.sessaoSalva = null;
    },
  },
}));

vi.mock('../utils/passwordHash', () => ({
  gerarHashSenha: async (senha: string) => ({ hash: `hash:${senha}`, salt: 'sal', iterations: 1 }),
  verificarSenha: async () => true,
}));

const { AuthService, errosTrocaSenha, mensagemErroLogin } = await import('./AuthService');

const usuarioApi = {
  id: 3,
  name: 'Paulo',
  email: 'paulo@dc.gov.br',
  perfil: 'vistoriador',
  deve_trocar_senha: true,
};

beforeEach(() => {
  state.request.mockReset();
  state.put.mockReset();
  state.limparCredencial.mockReset();
  state.salvarCredencial.mockReset();
  state.credencial = null;
  state.sessaoSalva = null;
});

describe('AuthService — conta desativada', () => {
  const desativada = { message: 'Conta desativada.', status: 403, code: 'conta_desativada' };

  it('apaga do aparelho a credencial offline desta conta', async () => {
    state.credencial = { email: 'Paulo@dc.gov.br', passwordHash: 'x' };
    state.request.mockRejectedValue(desativada);

    await expect(new AuthService().login(' paulo@dc.gov.br', 'segredo123')).rejects.toMatchObject({
      code: 'conta_desativada',
    });
    expect(state.limparCredencial).toHaveBeenCalledTimes(1);
  });

  it('não apaga a credencial de outro agente guardada no aparelho', async () => {
    state.credencial = { email: 'rita@dc.gov.br', passwordHash: 'x' };
    state.request.mockRejectedValue(desativada);

    await expect(new AuthService().login('paulo@dc.gov.br', 'segredo123')).rejects.toBeTruthy();
    expect(state.limparCredencial).not.toHaveBeenCalled();
  });

  it('senha errada não apaga a credencial', async () => {
    state.credencial = { email: 'paulo@dc.gov.br', passwordHash: 'x' };
    state.request.mockRejectedValue({ message: 'Credenciais inválidas.', status: 401 });

    await expect(new AuthService().login('paulo@dc.gov.br', 'errada')).rejects.toMatchObject({ status: 401 });
    expect(state.limparCredencial).not.toHaveBeenCalled();
  });
});

describe('AuthService — troca de senha', () => {
  const entrar = async () => {
    const auth = new AuthService();
    state.request.mockResolvedValue({ token: 'tok-1', user: usuarioApi });
    await auth.login('paulo@dc.gov.br', 'temporaria1');
    // O login grava a credencial offline em segundo plano: espera antes de zerar.
    await vi.waitFor(() => expect(state.salvarCredencial).toHaveBeenCalled());
    state.salvarCredencial.mockReset();
    return auth;
  };

  it('envia as senhas, libera o app e regrava a credencial offline com a senha nova', async () => {
    const auth = await entrar();
    state.put.mockResolvedValue({ user: { ...usuarioApi, deve_trocar_senha: false } });

    const usuario = await auth.trocarSenha({
      senhaAtual: 'temporaria1',
      novaSenha: 'minhasenha123',
      confirmacao: 'minhasenha123',
    });

    expect(state.put).toHaveBeenCalledWith(
      '/perfil/senha',
      { senha_atual: 'temporaria1', nova_senha: 'minhasenha123', nova_senha_confirmation: 'minhasenha123' },
      expect.anything()
    );
    expect(usuario.deveTrocarSenha).toBe(false);
    // Mesmo token: este aparelho continua conectado.
    expect(auth.tokenAtual()).toBe('tok-1');
    expect(state.sessaoSalva?.usuario).toMatchObject({ deveTrocarSenha: false });
    expect(state.salvarCredencial).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'paulo@dc.gov.br', passwordHash: 'hash:minhasenha123', token: 'tok-1' })
    );
  });

  it('senha atual errada: mantém a sessão como estava', async () => {
    const auth = await entrar();
    state.put.mockRejectedValue({
      message: 'Erro de validação.',
      status: 422,
      errors: { senha_atual: ['A senha atual está incorreta.'] },
    });

    await expect(
      auth.trocarSenha({ senhaAtual: 'errada', novaSenha: 'minhasenha123', confirmacao: 'minhasenha123' })
    ).rejects.toMatchObject({ status: 422 });
    expect(state.sessaoSalva?.usuario).toMatchObject({ deveTrocarSenha: true });
    expect(state.salvarCredencial).not.toHaveBeenCalled();
  });
});

describe('mensagens', () => {
  it('login: conta desativada e excesso de tentativas', () => {
    expect(mensagemErroLogin({ message: 'x', status: 403, code: 'conta_desativada' })).toBe(
      'Esta conta está desativada. Procure o administrador do sistema.'
    );
    expect(mensagemErroLogin({ message: 'x', status: 429 })).toBe(
      'Muitas tentativas de login. Aguarde um minuto e tente de novo.'
    );
  });

  it('troca de senha: erros por campo, sem internet e genérico', () => {
    expect(
      errosTrocaSenha({
        message: 'x',
        status: 422,
        errors: { senha_atual: ['A senha atual está incorreta.'], nova_senha: ['Curta.'] },
      })
    ).toEqual({ senhaAtual: 'A senha atual está incorreta.', novaSenha: 'Curta.' });
    expect(errosTrocaSenha({ message: 'x', status: 0 }).geral).toMatch(/Sem conexão/);
    expect(errosTrocaSenha({ message: 'SQLSTATE...', status: 500 }).geral).toBe(
      'Não foi possível trocar a senha agora. Tente novamente.'
    );
  });
});
