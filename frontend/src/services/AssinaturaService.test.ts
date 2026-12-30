import { vi } from 'vitest';
import { StatusVistoria } from '@/domain/entities';

const state = vi.hoisted(() => ({
  online: true,
  local: null as { latitude: number; longitude: number } | null,
  post: vi.fn(),
  get: vi.fn(),
  cache: new Map<string, Record<string, unknown>>(),
}));

vi.mock('../data', () => ({
  isApiError: (e: unknown) => typeof e === 'object' && e !== null && 'status' in e,
  apiClient: { post: state.post, get: state.get },
  obterLocalizacaoAtual: async () => state.local,
  env: { API_URL: 'http://api.local' },
  ehFotoLocal: (v: string) => v.startsWith('foto-local://'),
  localDb: {
    formularios: async () => ({
      put: async ({ id, payload }: { id: string; payload: Record<string, unknown> }) => {
        state.cache.set(id, payload);
      },
    }),
  },
}));

vi.mock('../sync', () => ({
  networkAdapter: { isOnline: () => state.online },
}));

const { assinaturaService, mensagemErroAssinatura, mensagemErroFilaHomologacao } = await import('./AssinaturaService');

/** Formulário devolvido por `POST /formularios/{id}/assinar`. */
const respostaAssinada = {
  formulario: {
    id: 10,
    protocolo: '2026/00042',
    status: 'assinado',
    esta_assinado: true,
    codigo_verificador: 'DC-2026-K7QP-3MZX',
    validacao_url: 'http://api.local/api/validar/DC-2026-K7QP-3MZX',
    assinado_em: '2026-12-22T17:32:00+00:00',
    assinaturas: [
      {
        papel: 'analista_tecnico',
        nome_assinante: 'Paulo Agente',
        cargo: 'Analista Técnico',
        matricula: 'MAT-1020',
        assinado_em: '2026-12-22T17:32:00+00:00',
      },
    ],
  },
};

beforeEach(() => {
  state.online = true;
  state.local = null;
  state.cache.clear();
  state.post.mockReset();
  state.get.mockReset();
});

describe('assinaturaService.assinar', () => {
  it('envia a senha e a localização, e devolve a vistoria lacrada', async () => {
    state.local = { latitude: -8.89, longitude: -36.49 };
    state.post.mockResolvedValue(respostaAssinada);

    const situacao = await assinaturaService.assinar('10', 'segredo123', { matricula: 'MAT-1020' });

    expect(state.post).toHaveBeenCalledWith(
      '/formularios/10/assinar',
      expect.objectContaining({
        password: 'segredo123',
        papel: 'analista_tecnico',
        matricula: 'MAT-1020',
        latitude: -8.89,
        longitude: -36.49,
      }),
      expect.anything()
    );
    expect(situacao).toEqual({
      status: StatusVistoria.ASSINADA,
      protocolo: '2026/00042',
      autenticidade: {
        codigoVerificador: 'DC-2026-K7QP-3MZX',
        validacaoUrl: 'http://api.local/api/validar/DC-2026-K7QP-3MZX',
        assinadoEm: new Date('2026-12-22T17:32:00+00:00'),
        assinaturas: [
          {
            papel: 'analista_tecnico',
            nomeAssinante: 'Paulo Agente',
            cargo: 'Analista Técnico',
            matricula: 'MAT-1020',
            assinadoEm: new Date('2026-12-22T17:32:00+00:00'),
          },
        ],
      },
    });
  });

  it('sem GPS (permissão negada ou sem sinal) assina mesmo assim, sem localização', async () => {
    state.post.mockResolvedValue(respostaAssinada);

    await assinaturaService.assinar('10', 'segredo123');

    const corpo = state.post.mock.calls[0][1] as Record<string, unknown>;
    expect(corpo.latitude).toBeUndefined();
    expect(corpo.longitude).toBeUndefined();
  });

  it('guarda a vistoria assinada no aparelho: a Home mostra "Assinada" também sem internet', async () => {
    state.post.mockResolvedValue(respostaAssinada);

    await assinaturaService.assinar('10', 'segredo123');

    expect(state.cache.get('10')).toMatchObject({ status: 'assinado' });
  });

  it('sem internet, avisa antes de tentar', async () => {
    state.online = false;

    await expect(assinaturaService.assinar('10', 'segredo123')).rejects.toMatchObject({ status: 0 });
    expect(state.post).not.toHaveBeenCalled();
  });

  it('vistoria ainda na fila não pode ser assinada', async () => {
    await expect(assinaturaService.assinar('fila-1', 'segredo123')).rejects.toMatchObject({ status: 409 });
    expect(state.post).not.toHaveBeenCalled();
  });
});

describe('mensagemErroAssinatura', () => {
  it('mostra a frase do servidor (ex: senha incorreta)', () => {
    expect(
      mensagemErroAssinatura({ message: 'Senha incorreta. Não foi possível confirmar a assinatura.', status: 422 })
    ).toBe('Senha incorreta. Não foi possível confirmar a assinatura.');
  });

  it('sem conexão e erro do servidor viram frases para o agente', () => {
    expect(mensagemErroAssinatura({ message: 'Failed to fetch', status: 0 })).toContain('Sem conexão');
    expect(mensagemErroAssinatura({ message: 'SQLSTATE[...]', status: 500 })).toBe(
      'Não foi possível assinar agora. Tente novamente.'
    );
  });
});

describe('homologação pelo administrador', () => {
  it('homologa com o papel de chefia e guarda quem fez a vistoria', async () => {
    state.post.mockResolvedValue({
      formulario: {
        ...respostaAssinada.formulario,
        status: 'homologado',
        user_id: 3,
        user: { id: 3, name: 'Paulo Agente' },
      },
    });

    const situacao = await assinaturaService.assinar('10', 'senhaadmin', {}, 'chefia_gerente');

    expect(state.post).toHaveBeenCalledWith(
      '/formularios/10/assinar',
      expect.objectContaining({ password: 'senhaadmin', papel: 'chefia_gerente' }),
      expect.anything()
    );
    expect(situacao).toMatchObject({ status: StatusVistoria.HOMOLOGADA, donoId: '3', autorNome: 'Paulo Agente' });
  });

  it('lista a fila de homologação com o autor e guarda cada vistoria no aparelho', async () => {
    state.get.mockResolvedValue({
      data: [
        { id: 10, titular: 'Maria', status: 'assinado', protocolo: '2026/00042', user_id: 3, user: { id: 3, name: 'Paulo Agente' } },
      ],
    });

    const fila = await assinaturaService.listarPendentesDeHomologacao();

    expect(state.get).toHaveBeenCalledWith('/homologacoes/pendentes', expect.anything());
    expect(fila).toMatchObject([
      { id: '10', nomeSolicitante: 'Maria', status: StatusVistoria.ASSINADA, agenteResponsavelNome: 'Paulo Agente' },
    ]);
    expect(state.cache.get('10')).toMatchObject({ protocolo: '2026/00042' });
  });

  it('sem internet, a fila avisa antes de tentar', async () => {
    state.online = false;

    const erro = await assinaturaService.listarPendentesDeHomologacao().catch((e) => e);

    expect(state.get).not.toHaveBeenCalled();
    expect(mensagemErroFilaHomologacao(erro)).toMatch(/Sem conexão/);
    expect(mensagemErroFilaHomologacao({ message: 'SQLSTATE', status: 500 })).toBe(
      'Não foi possível carregar as vistorias a homologar. Tente novamente.'
    );
  });
});
