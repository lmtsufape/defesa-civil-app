import { vi } from 'vitest';
import { FORMULARIO_INICIAL_VAZIO, FormularioVistoria } from '@/domain/entities';

type ItemFila = {
  id: string;
  entity: string;
  operation: 'create' | 'update';
  payload: Record<string, unknown>;
  userId?: string;
  targetId?: string;
  status?: string;
};

const state = vi.hoisted(() => ({
  online: true,
  fila: new Map<string, ItemFila>(),
  meta: new Map<string, unknown>(),
  rascunhos: [] as { chave: string; payload: Record<string, unknown> }[],
  post: vi.fn(),
  put: vi.fn(),
  arquivos: new Map<string, Blob>(),
}));

vi.mock('../data', () => ({
  isApiError: (e: unknown) => typeof e === 'object' && e !== null && 'status' in e,
  apiClient: { post: state.post, put: state.put },
  ehFotoLocal: (v: string) => v.startsWith('foto-local://'),
  dataUrlParaBlob: () => new Blob(['antigo'], { type: 'image/jpeg' }),
  fotoLocalStore: {
    lerBlob: async (ref: string) => {
      const blob = state.arquivos.get(ref);
      if (!blob) throw new Error('arquivo não existe');
      return blob;
    },
    remover: async (ref: string) => {
      state.arquivos.delete(ref);
    },
  },
  localDb: {
    formularios: async () => ({ put: vi.fn(async () => undefined) }),
    meta: async () => ({
      get: async (key: string) => state.meta.get(key),
      set: async (key: string, value: unknown) => {
        state.meta.set(key, value);
      },
    }),
    rascunhos: async () => ({ getAll: async () => state.rascunhos }),
    queue: async () => ({
      get: async (id: string) => state.fila.get(id),
      getByEntity: async (entity: string) => [...state.fila.values()].filter((i) => i.entity === entity),
      push: async (item: Omit<ItemFila, 'id'>) => {
        const novo = { ...item, id: String(state.fila.size + 1) };
        state.fila.set(novo.id, novo);
        return novo;
      },
      update: async (id: string, patch: Partial<ItemFila>) => {
        const item = state.fila.get(id);
        if (item) state.fila.set(id, { ...item, ...patch });
      },
      remove: async (id: string) => {
        state.fila.delete(id);
      },
    }),
  },
}));

vi.mock('../sync', () => ({
  networkAdapter: { isOnline: () => state.online },
  syncEngine: { sincronizarEmBreve: vi.fn(), reservar: vi.fn(async () => () => undefined) },
}));

const { envioFormularioService, sincronizarItemFormulario } = await import('./EnvioFormularioService');

const formulario = (): FormularioVistoria => ({
  ...FORMULARIO_INICIAL_VAZIO,
  identificacao: {
    localidade: 'Centro',
    setor: '',
    titular: 'Maria',
    endereco: 'Rua A',
    numero: '1',
  },
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const chaveEnviada = (chamada: number): unknown =>
  (state.post.mock.calls[chamada][1] as Record<string, unknown>).chave_envio;

beforeEach(() => {
  state.online = true;
  state.fila.clear();
  state.meta.clear();
  state.rascunhos = [];
  state.arquivos.clear();
  state.post.mockReset();
  state.put.mockReset();
});

const comFotos = (): FormularioVistoria => {
  const f = formulario();
  return {
    ...f,
    caracteristicasImovel: {
      ...f.caracteristicasImovel,
      imagemLocalizacao: ['foto-local://a.jpg', 'foto-local://b.jpg'],
    },
  };
};

describe('envioFormularioService.enviar — chave de envio', () => {
  it('envia um UUID v4 como chave_envio', async () => {
    state.post.mockResolvedValue({ formulario: { id: 10 } });

    const resultado = await envioFormularioService.enviar(formulario());

    expect(resultado).toEqual({ enviado: true, id: '10' });
    expect(chaveEnviada(0)).toMatch(UUID);
  });

  it('gera uma chave diferente para cada formulário novo', async () => {
    state.post.mockResolvedValue({ formulario: { id: 10 } });

    await envioFormularioService.enviar(formulario());
    await envioFormularioService.enviar(formulario());

    expect(chaveEnviada(0)).not.toBe(chaveEnviada(1));
  });

  it('ao cair na fila por timeout, guarda a MESMA chave que foi enviada', async () => {
    state.post.mockRejectedValue({ message: 'Tempo de conexão esgotado.', status: 0 });

    const resultado = await envioFormularioService.enviar(formulario());

    expect(resultado).toMatchObject({ enviado: false, motivoFila: 'sem-conexao' });
    const [item] = [...state.fila.values()];
    expect(item.payload.chave_envio).toBe(chaveEnviada(0));
  });

  it('erro do servidor (500) também vai para a fila, mas avisa que o problema foi o servidor', async () => {
    state.post.mockRejectedValue({ message: 'SQLSTATE[42P01]: Undefined table', status: 500 });

    const resultado = await envioFormularioService.enviar(formulario());

    expect(resultado).toMatchObject({ enviado: false, motivoFila: 'falha-servidor' });
    expect(state.fila.size).toBe(1);
  });

  it('editar um item da fila mantém a chave original', async () => {
    state.post.mockRejectedValueOnce({ message: 'Tempo de conexão esgotado.', status: 0 });
    const { id } = await envioFormularioService.enviar(formulario());
    const chaveOriginal = chaveEnviada(0);

    state.post.mockResolvedValueOnce({ formulario: { id: 10 } });
    await envioFormularioService.enviar(formulario(), id);

    expect(chaveEnviada(1)).toBe(chaveOriginal);
  });
});

describe('envioFormularioService.enviar — dono da vistoria na fila', () => {
  it('a vistoria que vai para a fila guarda o agente que a preencheu', async () => {
    state.online = false;

    await envioFormularioService.enviar(formulario(), null, '7');

    const [item] = [...state.fila.values()];
    expect(item.userId).toBe('7');
  });
});

describe('envioFormularioService.enviar — fotos como arquivo', () => {
  beforeEach(() => {
    state.arquivos.set('foto-local://a.jpg', new Blob(['a'], { type: 'image/jpeg' }));
    state.arquivos.set('foto-local://b.jpg', new Blob(['b'], { type: 'image/jpeg' }));
  });

  it('envia os dados sem as fotos e depois as fotos do campo em multipart', async () => {
    state.post
      .mockResolvedValueOnce({ formulario: { id: 10 } })
      .mockResolvedValueOnce({ fotos: {}, fotos_urls: {} });

    await envioFormularioService.enviar(comFotos());

    const [urlDados, dados] = state.post.mock.calls[0];
    expect(urlDados).toBe('/formularios');
    expect(dados).not.toHaveProperty('imagemLocalizacao');

    const [urlFotos, corpo] = state.post.mock.calls[1];
    expect(urlFotos).toBe('/formularios/10/fotos');
    expect(corpo).toBeInstanceOf(FormData);
    expect((corpo as FormData).getAll('imagemLocalizacao[]')).toHaveLength(2);
  });

  it('apaga as fotos do aparelho depois que o servidor recebeu', async () => {
    state.post
      .mockResolvedValueOnce({ formulario: { id: 10 } })
      .mockResolvedValueOnce({ fotos: {}, fotos_urls: {} });

    await envioFormularioService.enviar(comFotos());

    expect(state.arquivos.size).toBe(0);
  });

  it('falha nas fotos não volta para a tela: vai para a fila com a mesma chave', async () => {
    state.post
      .mockResolvedValueOnce({ formulario: { id: 10 } })
      .mockRejectedValueOnce({ message: 'Too Large', status: 413 });

    const resultado = await envioFormularioService.enviar(comFotos());

    expect(resultado.enviado).toBe(false);
    const [item] = [...state.fila.values()];
    expect(item.payload.chave_envio).toBe(chaveEnviada(0));
    expect(item.payload.imagemLocalizacao).toEqual(['foto-local://a.jpg', 'foto-local://b.jpg']);
    // As fotos continuam no aparelho para o reenvio.
    expect(state.arquivos.size).toBe(2);
  });

  it('erro de validação nos dados continua voltando para a tela', async () => {
    state.post.mockRejectedValueOnce({ message: 'Inválido', status: 422, errors: {} });

    await expect(envioFormularioService.enviar(comFotos())).rejects.toMatchObject({ status: 422 });
    expect(state.fila.size).toBe(0);
  });
});

describe('envioFormularioService.enviar — correção de vistoria já enviada', () => {
  const FOTO_SERVIDOR = 'http://api.local/storage/vistorias/fotos/10/antiga.jpg';

  const corrigida = (): FormularioVistoria => {
    const f = formulario();
    return {
      ...f,
      identificacao: { ...f.identificacao, titular: 'Maria Santos' },
      caracteristicasImovel: {
        ...f.caracteristicasImovel,
        imagemLocalizacao: [FOTO_SERVIDOR, 'foto-local://nova.jpg'],
      },
    };
  };

  beforeEach(() => {
    state.arquivos.set('foto-local://nova.jpg', new Blob(['nova'], { type: 'image/jpeg' }));
  });

  it('usa PUT na vistoria (nunca cria outra) e soma só as fotos novas', async () => {
    state.put.mockResolvedValue({ formulario: { id: 10 } });
    state.post.mockResolvedValue({ fotos: {}, fotos_urls: {} });

    const resultado = await envioFormularioService.enviar(corrigida(), '10', '7');

    expect(resultado).toEqual({ enviado: true, id: '10' });
    const [url, corpo] = state.put.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('/formularios/10');
    expect(corpo.titular).toBe('Maria Santos');
    expect(corpo).not.toHaveProperty('chave_envio');
    // A foto que já está no servidor vai no PUT para ser mantida; campo esvaziado vai como lista vazia.
    expect(corpo.imagemLocalizacao).toEqual([FOTO_SERVIDOR]);
    expect(corpo.imagemPiso).toEqual([]);

    expect(state.post).toHaveBeenCalledTimes(1);
    const [urlFotos, form] = state.post.mock.calls[0] as [string, FormData];
    expect(urlFotos).toBe('/formularios/10/fotos');
    expect(form.get('append')).toBe('1');
    expect(form.getAll('imagemLocalizacao[]')).toHaveLength(1);
  });

  it('sem internet, vai para a fila como correção da vistoria; corrigir de novo atualiza o mesmo item', async () => {
    state.online = false;

    const { id } = await envioFormularioService.enviar(corrigida(), '10', '7');
    await envioFormularioService.enviar(corrigida(), '10', '7');

    expect(id).toBe('fila-1');
    expect(state.fila.size).toBe(1);
    expect(state.fila.get('1')).toMatchObject({ operation: 'update', targetId: '10', userId: '7' });
  });

  it('vistoria já assinada no servidor (403) volta para a tela, sem ir para a fila', async () => {
    state.put.mockRejectedValue({ message: 'Vistoria assinada não pode ser alterada.', status: 403 });

    await expect(envioFormularioService.enviar(corrigida(), '10')).rejects.toMatchObject({ status: 403 });
    expect(state.fila.size).toBe(0);
  });
});

describe('envioFormularioService.enviar — item da fila que já foi enviado', () => {
  it('corrige a vistoria que o item criou em vez de criar outra com chave nova', async () => {
    state.meta.set('fila-enviada', { '1': { servidorId: '10', em: Date.now() } });
    state.put.mockResolvedValue({ formulario: { id: 10 } });

    const resultado = await envioFormularioService.enviar(formulario(), 'fila-1', '7');

    expect(resultado).toEqual({ enviado: true, id: '10' });
    expect(state.put).toHaveBeenCalledWith('/formularios/10', expect.anything(), expect.anything());
    expect(state.post).not.toHaveBeenCalled();
  });

  it('a fila registra para qual vistoria o item virou ao enviá-lo', async () => {
    state.post.mockResolvedValue({ formulario: { id: 10 } });

    await sincronizarItemFormulario({
      id: '1',
      entity: 'formularios',
      operation: 'create',
      payload: { titular: 'Maria', chave_envio: 'abc' },
      createdAt: 0,
      attempts: 0,
      status: 'pendente',
      nextAttemptAt: 0,
    });

    expect(state.meta.get('fila-enviada')).toMatchObject({ '1': { servidorId: '10' } });
  });

  it('a fila envia a correção com PUT na vistoria de destino', async () => {
    state.put.mockResolvedValue({ formulario: { id: 10 } });

    await sincronizarItemFormulario({
      id: '2',
      entity: 'formularios',
      operation: 'update',
      targetId: '10',
      payload: { titular: 'Maria' },
      createdAt: 0,
      attempts: 0,
      status: 'pendente',
      nextAttemptAt: 0,
    });

    expect(state.put).toHaveBeenCalledWith('/formularios/10', expect.anything(), expect.anything());
    expect(state.post).not.toHaveBeenCalled();
  });
});

describe('fotos do aparelho depois do envio', () => {
  it('não apaga a foto que outro rascunho ainda usa', async () => {
    state.arquivos.set('foto-local://a.jpg', new Blob(['a'], { type: 'image/jpeg' }));
    state.arquivos.set('foto-local://b.jpg', new Blob(['b'], { type: 'image/jpeg' }));
    state.rascunhos = [
      {
        chave: '7:fila-3',
        payload: { caracteristicasImovel: { imagemLocalizacao: ['foto-local://a.jpg'] } },
      },
    ];
    state.post
      .mockResolvedValueOnce({ formulario: { id: 10 } })
      .mockResolvedValueOnce({ fotos: {}, fotos_urls: {} });

    await envioFormularioService.enviar(comFotos(), null, '7');

    expect([...state.arquivos.keys()]).toEqual(['foto-local://a.jpg']);
  });

  it('o rascunho do próprio formulário enviado não segura as fotos', async () => {
    state.arquivos.set('foto-local://a.jpg', new Blob(['a'], { type: 'image/jpeg' }));
    state.arquivos.set('foto-local://b.jpg', new Blob(['b'], { type: 'image/jpeg' }));
    state.rascunhos = [
      {
        chave: '7:novo',
        payload: { caracteristicasImovel: { imagemLocalizacao: ['foto-local://a.jpg', 'foto-local://b.jpg'] } },
      },
    ];
    state.post
      .mockResolvedValueOnce({ formulario: { id: 10 } })
      .mockResolvedValueOnce({ fotos: {}, fotos_urls: {} });

    await envioFormularioService.enviar(comFotos(), null, '7');

    expect(state.arquivos.size).toBe(0);
  });
});
