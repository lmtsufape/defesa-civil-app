import { useCallback, useEffect, useMemo, useState } from 'react';
import { useIonViewWillEnter } from '@ionic/react';
import { ContagemVistorias, Vistoria } from '@/domain/entities';
import {
  buscarVistorias,
  contarVistoriasPorStatus,
  filtrarVistoriasPorStatus,
  FiltroStatus,
  ListarVistoriasUseCase,
} from '@/domain/useCases';
import { vistoriaService } from '@/services';
import { syncEngine } from '@/sync';

/**
 * Gerencia carregamento, filtragem, busca e atualização automática (via fila
 * de sincronização) da lista de vistorias na tela Home.
 */
export const useVistoriasHome = (agenteId: string | undefined) => {
  const listarUseCase = useMemo(() => new ListarVistoriasUseCase(vistoriaService), []);

  const [todasVistorias, setTodasVistorias] = useState<Vistoria[]>([]);
  const [contagem, setContagem] = useState<ContagemVistorias>({
    pendentes: 0,
    concluidas: 0,
    total: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroStatus>('TODOS');
  const [isAtualizando, setIsAtualizando] = useState(false);

  /** `silencioso`: atualiza sem mostrar o loading de tela inteira. */
  const carregarDados = useCallback(async (silencioso = false) => {
    if (!agenteId) return;
    if (!silencioso) setIsLoading(true);
    try {
      const lista = await listarUseCase.executar(agenteId);
      setTodasVistorias(lista);
      setContagem(contarVistoriasPorStatus(lista));
    } catch (e) {
      console.warn('Não foi possível carregar as vistorias.', e);
    } finally {
      if (!silencioso) setIsLoading(false);
    }
  }, [listarUseCase, agenteId]);

  /**
   * Atualização manual (botão da Home): envia o que estiver na fila offline
   * e recarrega a lista sem esconder os cards.
   */
  const atualizar = useCallback(async () => {
    setIsAtualizando(true);
    try {
      await syncEngine.sincronizar().catch((e) =>
        console.warn('Falha ao sincronizar a fila offline.', e)
      );
      await carregarDados(true);
    } finally {
      setIsAtualizando(false);
    }
  }, [carregarDados]);

  useEffect(() => {
    if (agenteId) {
      carregarDados();
    }
  }, [agenteId, carregarDados]);

  useIonViewWillEnter(() => {
    carregarDados();
  }, [carregarDados]);

  useEffect(
    () =>
      syncEngine.assinar((resultado) => {
        if (resultado.sucessos > 0) carregarDados(true);
      }),
    [carregarDados]
  );

  const vistoriasFiltradas = useMemo(() => {
    const porStatus = filtrarVistoriasPorStatus(todasVistorias, filtro);
    return buscarVistorias(porStatus, busca);
  }, [todasVistorias, filtro, busca]);

  return {
    vistoriasFiltradas,
    contagem,
    isLoading,
    busca,
    setBusca,
    filtro,
    setFiltro,
    atualizar,
    isAtualizando,
  };
};

