import { vi } from 'vitest';
import { LocalSyncQueueRow } from '@/data';
import { calcularEspera, SyncEngine, SyncQueue } from './syncEngine';

const AGORA = 1_000_000;

const item = (id: string, entity = 'formularios', extra: Partial<LocalSyncQueueRow> = {}): LocalSyncQueueRow => ({
  id,
  entity,
  operation: 'create',
  payload: {},
  createdAt: 0,
  attempts: 0,
  status: 'pendente',
  nextAttemptAt: 0,
  ...extra,
});

/** Fila em memória com a mesma regra de "pronto" da fila SQLite. */
const criarFila = (itens: LocalSyncQueueRow[]) => {
  const linhas = new Map(itens.map((i) => [i.id, { ...i }]));
  const fila: SyncQueue = {
    getProntos: async (agora) =>
      [...linhas.values()].filter((i) => i.status === 'pendente' && i.nextAttemptAt <= agora),
    getAllOrdered: async () => [...linhas.values()],
    update: async (id, patch) => linhas.set(id, { ...linhas.get(id)!, ...patch }),
    remove: async (id) => {
      linhas.delete(id);
    },
    count: async () => [...linhas.values()].filter((i) => i.status === 'pendente').length,
  };
  return { fila, linhas };
};

const criarMotor = (itens: LocalSyncQueueRow[], online = true) => {
  const { fila, linhas } = criarFila(itens);
  const motor = new SyncEngine({ fila: async () => fila, isOnline: () => online, agora: () => AGORA });
  return { motor, linhas };
};

const apiErro = (status: number) => ({ message: `HTTP ${status}`, status });

describe('SyncEngine', () => {
  it('remove da fila os itens enviados com sucesso', async () => {
    const { motor, linhas } = criarMotor([item('a'), item('b')]);
    const enviados: string[] = [];
    motor.registrar('formularios', async (i) => {
      enviados.push(i.id);
    });

    const resultado = await motor.sincronizar();

    expect(enviados).toEqual(['a', 'b']);
    expect(resultado).toMatchObject({ total: 2, sucessos: 2, falhas: 0 });
    expect(linhas.size).toBe(0);
  });

  it('marca como erro definitivo quando o servidor recusa os dados (422)', async () => {
    const { motor, linhas } = criarMotor([item('a')]);
    motor.registrar('formularios', async () => {
      throw apiErro(422);
    });

    await motor.sincronizar();

    expect(linhas.get('a')).toMatchObject({
      status: 'erro',
      attempts: 1,
      lastError: 'O servidor recusou alguns campos. Abra a vistoria e confira os dados.',
    });
    expect(await motor.pendentes()).toBe(0);
  });

  it('senha temporária ainda não trocada (403) para a rodada sem marcar a vistoria como recusada', async () => {
    const { motor, linhas } = criarMotor([item('a'), item('b')]);
    const tentados: string[] = [];
    motor.registrar('formularios', async (i) => {
      tentados.push(i.id);
      throw { ...apiErro(403), code: 'troca_de_senha_obrigatoria' };
    });

    const resultado = await motor.sincronizar();

    expect(tentados).toEqual(['a']);
    expect(resultado.interrompidoPor).toBe('sessao');
    expect(linhas.get('a')).toMatchObject({ status: 'pendente', attempts: 0 });
    expect(linhas.get('b')).toMatchObject({ status: 'pendente', attempts: 0 });
  });

  it('outro 403 continua sendo recusa definitiva', async () => {
    const { motor, linhas } = criarMotor([item('a')]);
    motor.registrar('formularios', async () => {
      throw apiErro(403);
    });

    await motor.sincronizar();

    expect(linhas.get('a')?.status).toBe('erro');
  });

  it('agenda nova tentativa com espera crescente em erro de servidor (500)', async () => {
    const { motor, linhas } = criarMotor([item('a', 'formularios', { attempts: 2 })]);
    motor.registrar('formularios', async () => {
      throw apiErro(500);
    });

    await motor.sincronizar();

    expect(linhas.get('a')).toMatchObject({
      status: 'pendente',
      attempts: 3,
      nextAttemptAt: AGORA + calcularEspera(3),
    });
  });

  it('o card nunca recebe o erro técnico do servidor (ex: SQL)', async () => {
    const { motor, linhas } = criarMotor([item('a')]);
    motor.registrar('formularios', async () => {
      throw { message: 'SQLSTATE[42P01]: Undefined table: relation "x" does not exist', status: 500 };
    });

    await motor.sincronizar();

    expect(linhas.get('a')?.lastError).toBe('O servidor está com um problema no momento.');
  });

  it('não reenvia itens que ainda estão esperando', async () => {
    const { motor } = criarMotor([item('a', 'formularios', { nextAttemptAt: AGORA + 1 })]);
    const handler = vi.fn();
    motor.registrar('formularios', handler);

    await motor.sincronizar();

    expect(handler).not.toHaveBeenCalled();
  });

  it('manual (pedido do usuário): envia também os que estão esperando e os recusados antes', async () => {
    const { motor, linhas } = criarMotor([
      item('esperando', 'formularios', { nextAttemptAt: AGORA + 60 * 60_000 }),
      item('recusado', 'formularios', { status: 'erro', attempts: 3 }),
    ]);
    const handler = vi.fn();
    motor.registrar('formularios', handler);

    await motor.sincronizar({ manual: true });

    expect(handler).toHaveBeenCalledTimes(2);
    expect(linhas.size).toBe(0);
  });

  it.each([
    [0, 'offline'],
    [401, 'sessao'],
  ])('para a rodada sem punir os itens quando o erro é %s', async (status, motivo) => {
    const { motor, linhas } = criarMotor([item('a'), item('b')]);
    const handler = vi.fn(async () => {
      throw apiErro(status);
    });
    motor.registrar('formularios', handler);

    const resultado = await motor.sincronizar();

    expect(resultado.interrompidoPor).toBe(motivo);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(linhas.get('a')).toMatchObject({ attempts: 0, status: 'pendente' });
  });

  it('não faz nada sem internet', async () => {
    const { motor } = criarMotor([item('a')], false);
    const handler = vi.fn();
    motor.registrar('formularios', handler);

    expect(await motor.sincronizar()).toMatchObject({ total: 0, interrompidoPor: 'offline' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('só envia as vistorias do agente logado (e as antigas, sem dono)', async () => {
    const { motor, linhas } = criarMotor([
      item('minha', 'formularios', { userId: '1' }),
      item('de-outro-agente', 'formularios', { userId: '2' }),
      item('antiga-sem-dono'),
    ]);
    const enviados: string[] = [];
    motor.registrar('formularios', async (i) => {
      enviados.push(i.id);
    });
    motor.definirUsuario('1');

    await motor.sincronizar({ manual: true });

    expect(enviados).toEqual(['minha', 'antiga-sem-dono']);
    expect([...linhas.keys()]).toEqual(['de-outro-agente']);
  });

  it('sem agente logado, não envia vistoria que tem dono', async () => {
    const { motor } = criarMotor([item('a', 'formularios', { userId: '1' })]);
    const handler = vi.fn();
    motor.registrar('formularios', handler);
    motor.definirUsuario(null);

    await motor.sincronizar();

    expect(handler).not.toHaveBeenCalled();
  });

  it('sem handler registrado, para a rodada SEM marcar a vistoria como erro', async () => {
    const { motor, linhas } = criarMotor([item('a', 'desconhecida')]);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const resultado = await motor.sincronizar();

    expect(resultado.interrompidoPor).toBe('sem-handler');
    expect(linhas.get('a')).toMatchObject({ status: 'pendente', attempts: 0 });
  });

  it('exceção do próprio app (não é resposta da API) reenvia depois, não descarta', async () => {
    const { motor, linhas } = criarMotor([item('a')]);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    motor.registrar('formularios', async () => {
      throw new Error('falha ao ler a foto');
    });

    await motor.sincronizar();

    expect(linhas.get('a')).toMatchObject({ status: 'pendente', attempts: 1 });
  });

  it('não roda duas rodadas ao mesmo tempo', async () => {
    const { motor } = criarMotor([item('a')]);
    const handler = vi.fn(async () => {});
    motor.registrar('formularios', handler);

    const [r1, r2] = await Promise.all([motor.sincronizar(), motor.sincronizar()]);

    expect(r1).toBe(r2);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('não envia o item reservado (aberto no formulário) até ser liberado', async () => {
    const { motor, linhas } = criarMotor([item('a'), item('b')]);
    const enviados: string[] = [];
    motor.registrar('formularios', async (i) => {
      enviados.push(i.id);
    });

    const liberar = await motor.reservar('a');
    await motor.sincronizar();
    expect(enviados).toEqual(['b']);
    expect(linhas.has('a')).toBe(true);

    liberar();
    await motor.sincronizar();
    expect(enviados).toEqual(['b', 'a']);
  });

  it('reservar um item que está sendo enviado espera o envio terminar', async () => {
    const { motor, linhas } = criarMotor([item('a')]);
    let concluirEnvio: () => void = () => undefined;
    let avisarInicio: () => void = () => undefined;
    const iniciou = new Promise<void>((r) => (avisarInicio = r));
    motor.registrar('formularios', () => {
      avisarInicio();
      return new Promise<void>((r) => (concluirEnvio = r));
    });

    const rodada = motor.sincronizar();
    await iniciou;
    let reservou = false;
    const reserva = motor.reservar('a').then(() => {
      reservou = true;
    });
    await Promise.resolve();
    expect(reservou).toBe(false);

    concluirEnvio();
    await reserva;
    // Quem reservou já encontra a fila no estado final: o item foi enviado.
    expect(linhas.has('a')).toBe(false);
    await rodada;
  });

  it('se outro agente entra no meio da rodada, o restante da fila do anterior não vai com a conta dele', async () => {
    const { motor } = criarMotor([
      item('a', 'formularios', { userId: '1' }),
      item('b', 'formularios', { userId: '1' }),
    ]);
    const enviados: string[] = [];
    motor.registrar('formularios', async (i) => {
      enviados.push(i.id);
      motor.definirUsuario('2'); // logout + login de outro agente durante o envio de "a"
    });
    motor.definirUsuario('1');

    await motor.sincronizar();

    expect(enviados).toEqual(['a']);
  });

  it('avisa os assinantes ao fim de uma rodada com envios', async () => {
    const { motor } = criarMotor([item('a')]);
    motor.registrar('formularios', async () => {});
    const listener = vi.fn();
    const cancelar = motor.assinar(listener);

    await motor.sincronizar();
    cancelar();

    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ sucessos: 1 }));
  });
});

describe('calcularEspera', () => {
  it('dobra a cada tentativa e para em 1 hora', () => {
    expect(calcularEspera(1)).toBe(30_000);
    expect(calcularEspera(2)).toBe(60_000);
    expect(calcularEspera(3)).toBe(120_000);
    expect(calcularEspera(50)).toBe(60 * 60_000);
  });
});
