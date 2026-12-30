import { createRef } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { FORMULARIO_INICIAL_VAZIO, FormularioVistoria } from '@/domain/entities';

const mocks = vi.hoisted(() => ({
  appStateListeners: [] as Array<(estado: { isActive: boolean }) => void>,
  rascunho: {
    obter: vi.fn(),
    salvar: vi.fn(async () => undefined),
    descartar: vi.fn(async () => undefined),
  },
  enviar: vi.fn(),
  liberarReserva: vi.fn(),
  push: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@ionic/react', () => ({
  useIonRouter: () => ({ push: mocks.push }),
  useIonToast: () => [mocks.toast],
}));

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async (_evento: string, cb: (estado: { isActive: boolean }) => void) => {
      mocks.appStateListeners.push(cb);
      return { remove: vi.fn() };
    }),
  },
}));

vi.mock('@/services', () => ({
  rascunhoService: mocks.rascunho,
  envioFormularioService: {
    enviar: mocks.enviar,
    reservarParaEdicao: vi.fn(async () => mocks.liberarReserva),
  },
  formularioService: { obterPorVistoriaId: vi.fn() },
  mapearErrosBackend: vi.fn(),
}));

const { useFormularioWizard } = await import('./useFormularioWizard');

const AGENTE = '1';

const preenchido = (titular: string): FormularioVistoria => ({
  ...FORMULARIO_INICIAL_VAZIO,
  identificacao: { localidade: 'Centro', setor: '', titular, endereco: 'Rua A', numero: '' },
});

const montar = (id?: string) =>
  renderHook(() => useFormularioWizard(id, createRef<HTMLIonContentElement>(), AGENTE));

const irParaSegundoPlano = () =>
  act(() => mocks.appStateListeners.forEach((cb) => cb({ isActive: false })));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.appStateListeners = [];
  mocks.rascunho.obter.mockResolvedValue(null);
});

describe('useFormularioWizard — rascunho automático', () => {
  it('restaura o rascunho ao abrir: mesmos dados e mesma etapa', async () => {
    mocks.rascunho.obter.mockResolvedValue({
      vistoriaId: null,
      etapa: 6,
      formulario: preenchido('Maria'),
      atualizadoEm: new Date(),
    });

    const { result } = montar();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.etapaAtual).toBe(6);
    expect(result.current.dadosFormulario.identificacao.titular).toBe('Maria');
    expect(mocks.rascunho.obter).toHaveBeenCalledWith(AGENTE, null);
  });

  it('salva sozinho pouco depois de o agente alterar um campo', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.atualizarSecao('identificacao')(preenchido('João').identificacao));

    await waitFor(() =>
      expect(mocks.rascunho.salvar).toHaveBeenCalledWith(
        AGENTE,
        null,
        1,
        expect.objectContaining({
          identificacao: expect.objectContaining({ titular: 'João' }),
        })
      )
    );
  });

  it('salva NA HORA em que o app vai para segundo plano (ex: ao abrir a câmera)', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.atualizarSecao('identificacao')(preenchido('Ana').identificacao));
    irParaSegundoPlano();

    // Sem esperar o atraso normal do salvamento.
    expect(mocks.rascunho.salvar).toHaveBeenCalledTimes(1);
  });

  it('abrir o formulário sem alterar nada não cria rascunho', async () => {
    const { result, unmount } = montar();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    irParaSegundoPlano();
    unmount();

    expect(mocks.rascunho.salvar).not.toHaveBeenCalled();
  });

  it('depois de enviado, apaga o rascunho e não o recria ao sair da tela', async () => {
    mocks.rascunho.obter.mockResolvedValue({
      vistoriaId: null,
      etapa: 12,
      formulario: preenchido('Maria'),
      atualizadoEm: new Date(),
    });
    mocks.enviar.mockResolvedValue({ enviado: true, id: '55' });
    const { result, unmount } = montar();
    await waitFor(() => expect(result.current.estaNaUltimaEtapa).toBe(true));
    mocks.rascunho.salvar.mockClear();

    await act(() => result.current.handleProxima());
    unmount();

    expect(mocks.enviar).toHaveBeenCalledWith(expect.anything(), null, AGENTE);
    expect(mocks.rascunho.descartar).toHaveBeenCalledWith(AGENTE, null);
    expect(mocks.rascunho.salvar).not.toHaveBeenCalled();
  });

  it('erro do servidor ao concluir: avisa que ficou guardada, sem dizer "sem conexão"', async () => {
    mocks.rascunho.obter.mockResolvedValue({
      vistoriaId: null,
      etapa: 12,
      formulario: preenchido('Maria'),
      atualizadoEm: new Date(),
    });
    mocks.enviar.mockResolvedValue({ enviado: false, id: 'fila-1', motivoFila: 'falha-servidor' });
    const { result } = montar();
    await waitFor(() => expect(result.current.estaNaUltimaEtapa).toBe(true));

    await act(() => result.current.handleProxima());

    const mensagem = JSON.stringify(mocks.toast.mock.calls);
    expect(mensagem).toContain('O servidor não conseguiu salvar agora');
    expect(mensagem).not.toContain('Sem conexão');
  });

  it('vistoria da fila aberta: fica fora do envio automático até ser concluída', async () => {
    mocks.rascunho.obter.mockResolvedValue({
      vistoriaId: 'fila-3',
      etapa: 12,
      formulario: preenchido('Maria'),
      atualizadoEm: new Date(),
    });
    mocks.enviar.mockResolvedValue({ enviado: false, id: 'fila-3', motivoFila: 'sem-conexao' });
    const servicos = await import('@/services');
    const { result } = montar('fila-3');
    await waitFor(() => expect(result.current.estaNaUltimaEtapa).toBe(true));

    expect(servicos.envioFormularioService.reservarParaEdicao).toHaveBeenCalledWith('fila-3');
    // Reservou antes de ler os dados.
    const ordemReserva = vi.mocked(servicos.envioFormularioService.reservarParaEdicao).mock.invocationCallOrder[0];
    expect(ordemReserva).toBeLessThan(mocks.rascunho.obter.mock.invocationCallOrder[0]);
    expect(mocks.liberarReserva).not.toHaveBeenCalled();

    await act(() => result.current.handleProxima());

    expect(mocks.liberarReserva).toHaveBeenCalled();
  });
});
