import { vi } from 'vitest';
import { StatusVistoria, Vistoria } from '@/domain/entities';

const state = vi.hoisted(() => ({
  online: true,
  enviados: [] as Vistoria[],
  doCache: [] as Vistoria[],
  naFila: [] as Vistoria[],
}));

vi.mock('../data', () => ({
  isApiError: (e: unknown) => typeof e === 'object' && e !== null && 'status' in e,
}));

vi.mock('../sync', () => ({
  networkAdapter: { isOnline: () => state.online },
  syncEngine: { pendentes: vi.fn(async () => 0), sincronizar: vi.fn() },
}));

const listarEnviadosDoCache = vi.fn(async (agenteId?: string) =>
  state.doCache.filter((v) => !agenteId || v.agenteResponsavelId === agenteId)
);

vi.mock('./FormularioService', () => ({
  formularioService: {
    listarEnviados: vi.fn(async () => state.enviados),
    listarEnviadosDoCache,
    listarNaFila: vi.fn(async () => state.naFila),
  },
}));

const { vistoriaService } = await import('./VistoriaService');

const criarVistoria = (overrides: Partial<Vistoria>): Vistoria => ({
  id: '1',
  nomeSolicitante: 'Maria',
  endereco: 'Rua A',
  protocolo: 'P-1',
  status: StatusVistoria.ENVIADA,
  dataCriacao: new Date('2026-01-10T10:00:00Z'),
  ...overrides,
});

beforeEach(() => {
  state.online = true;
  state.enviados = [];
  state.doCache = [];
  state.naFila = [];
  vi.clearAllMocks();
});

describe('VistoriaService', () => {
  it('quando online, lista enviados + fila ordenados do mais recente ao mais antigo', async () => {
    state.enviados = [
      criarVistoria({ id: '10', dataCriacao: new Date('2026-01-01T10:00:00Z') }),
    ];
    state.naFila = [
      criarVistoria({
        id: 'fila-1',
        status: StatusVistoria.PENDENTE,
        dataCriacao: new Date('2026-01-05T10:00:00Z'),
      }),
    ];

    const lista = await vistoriaService.listarTodas();

    expect(lista.map((v) => v.id)).toEqual(['fila-1', '10']);
    expect(listarEnviadosDoCache).not.toHaveBeenCalled();
  });

  it('quando offline, usa cache local filtrado pelo agente e soma itens da fila', async () => {
    state.online = false;
    state.doCache = [
      criarVistoria({ id: '1', agenteResponsavelId: 'agente-1', dataCriacao: new Date('2026-01-02T10:00:00Z') }),
      criarVistoria({ id: '2', agenteResponsavelId: 'agente-2', dataCriacao: new Date('2026-01-03T10:00:00Z') }),
    ];
    state.naFila = [
      criarVistoria({
        id: 'fila-9',
        status: StatusVistoria.PENDENTE,
        dataCriacao: new Date('2026-01-04T10:00:00Z'),
      }),
    ];

    const lista = await vistoriaService.listarTodas('agente-1');

    expect(listarEnviadosDoCache).toHaveBeenCalledWith('agente-1');
    expect(lista.map((v) => v.id)).toEqual(['fila-9', '1']);
  });

  it('administrador offline vê também as vistorias dos outros agentes guardadas no aparelho', async () => {
    state.online = false;
    state.doCache = [
      criarVistoria({ id: '1', agenteResponsavelId: 'admin', dataCriacao: new Date('2026-01-02T10:00:00Z') }),
      criarVistoria({ id: '2', agenteResponsavelId: 'agente-2', dataCriacao: new Date('2026-01-03T10:00:00Z') }),
    ];

    const lista = await vistoriaService.listarTodas('admin', { deTodosOsAgentes: true });

    expect(listarEnviadosDoCache).toHaveBeenCalledWith(undefined);
    expect(lista.map((v) => v.id)).toEqual(['2', '1']);
  });

  it('contar retorna totais por status a partir de listarTodas', async () => {
    state.enviados = [
      criarVistoria({ id: '1', status: StatusVistoria.ENVIADA }),
      criarVistoria({ id: '2', status: StatusVistoria.ASSINADA }),
      criarVistoria({ id: '3', status: StatusVistoria.HOMOLOGADA }),
    ];
    state.naFila = [
      criarVistoria({ id: 'fila-1', status: StatusVistoria.PENDENTE }),
    ];

    const contagem = await vistoriaService.contar();

    expect(contagem).toEqual({ pendentes: 1, enviadas: 1, assinadas: 2, total: 4 });
  });

  it('a correção na fila aparece no lugar da vistoria enviada que ela corrige', async () => {
    state.enviados = [criarVistoria({ id: '10' }), criarVistoria({ id: '11' })];
    state.naFila = [
      criarVistoria({ id: 'fila-1', status: StatusVistoria.PENDENTE, corrigeVistoriaId: '10' }),
    ];

    const lista = await vistoriaService.listarTodas();

    expect(lista.map((v) => v.id).sort()).toEqual(['11', 'fila-1']);
  });

  it('não mostra duas vezes a vistoria que chegou ao servidor mas continua na fila (resposta perdida)', async () => {
    state.enviados = [criarVistoria({ id: '10', chaveEnvio: 'chave-a' })];
    state.naFila = [
      criarVistoria({ id: 'fila-1', status: StatusVistoria.PENDENTE, chaveEnvio: 'chave-a' }),
    ];

    const lista = await vistoriaService.listarTodas();

    expect(lista.map((v) => v.id)).toEqual(['fila-1']);
  });
});
