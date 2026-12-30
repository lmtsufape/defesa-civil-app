import { vi } from 'vitest';
import { apiClient, setUnauthorizedHandler } from './apiClient';

const responder = (status: number, corpo: unknown = {}) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(corpo), { status })
  );

describe('apiClient — sessão expirada (401)', () => {
  const handler = vi.fn();

  beforeEach(() => {
    handler.mockReset();
    setUnauthorizedHandler(handler);
  });

  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.restoreAllMocks();
  });

  it('avisa o handler quando uma requisição autenticada recebe 401', async () => {
    responder(401, { message: 'Unauthenticated.' });

    await expect(apiClient.get('/formularios')).rejects.toMatchObject({ status: 401 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('não avisa em 401 de requisição sem autenticação (ex: senha errada no /login)', async () => {
    responder(401, { message: 'Credenciais inválidas.' });

    await expect(
      apiClient.get('/login', { authenticated: false })
    ).rejects.toMatchObject({ status: 401 });
    expect(handler).not.toHaveBeenCalled();
  });

  it('repassa o code que o servidor manda no erro', async () => {
    responder(403, { message: 'Troque a senha.', code: 'troca_de_senha_obrigatoria' });

    await expect(apiClient.get('/formularios')).rejects.toMatchObject({
      status: 403,
      code: 'troca_de_senha_obrigatoria',
    });
  });

  it('não avisa em outros erros', async () => {
    responder(422, { message: 'Erro de validação.' });

    await expect(apiClient.get('/formularios')).rejects.toMatchObject({ status: 422 });
    expect(handler).not.toHaveBeenCalled();
  });
});
