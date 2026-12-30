import { useCallback, useEffect, useMemo, useState } from 'react';
import { useIonViewWillEnter } from '@ionic/react';
import { ContagemVistorias, Vistoria } from '@/domain/entities';
import {
  buscarVistorias,
  contarVistoriasPorStatus,
  filtrarVistoriasPorStatus,
  FiltroStatus,
  listarVistorias,
} from '@/domain/useCases';
import { Rascunho, rascunhoService, vistoriaService } from '@/services';
import { syncEngine } from '@/sync';

/**
 * Gerencia carregamento, filtragem, busca e atualização automática (via fila
 * de sincronização) da lista de vistorias na tela Home.
 *
 * `deTodosOsAgentes` (administrador): a lista inclui as vistorias dos outros
 * agentes também sem internet.
 */
export const useVistoriasHome = (agenteId: string | undefined, { deTodosOsAgentes = false } = {}) => {
  const [todasVistorias, setTodasVistorias] = useState<Vistoria[]>([]);
  const [contagem, setContagem] = useState<ContagemVistorias>({
    pendentes: 0,
    enviadas: 0,
    assinadas: 0,
    total: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroStatus>('TODOS');
  const [isAtualizando, setIsAtualizando] = useState(false);
  /** Formulários que ficaram pela metade (salvos automaticamente no aparelho). */
  const [rascunhos, setRascunhos] = useState<Rascunho[]>([]);

  /** `silencioso`: atualiza sem mostrar o loading de tela inteira. */
  const carregarDados = useCallback(async (silencioso = false) => {
    if (!agenteId) return;
    if (!silencioso) setIsLoading(true);
    try {
      const [lista, rascunhosDoAgente] = await Promise.all([
        deTodosOsAgentes
          ? vistoriaService.listarTodas(agenteId, { deTodosOsAgentes: true })
          : listarVistorias(vistoriaService, agenteId),
        rascunhoService.listar(agenteId).catch((e) => {
          console.warn('Não foi possível ler os rascunhos.', e);
          return [];
        }),
      ]);
      setTodasVistorias(lista);
      setContagem(contarVistoriasPorStatus(lista));
      setRascunhos(rascunhosDoAgente);
    } catch (e) {
      console.warn('Não foi possível carregar as vistorias.', e);
    } finally {
      if (!silencioso) setIsLoading(false);
    }
  }, [agenteId, deTodosOsAgentes]);

  /**
   * Atualização manual (botão da Home): envia TUDO o que estiver na fila
   * offline — inclusive o que estava esperando a próxima tentativa ou tinha
   * sido recusado — e recarrega a lista sem esconder os cards.
   */
  const atualizar = useCallback(async () => {
    setIsAtualizando(true);
    try {
      await syncEngine.sincronizar({ manual: true }).catch((e) =>
        console.warn('Falha ao sincronizar a fila offline.', e)
      );
      await carregarDados(true);
    } finally {
      setIsAtualizando(false);
    }
  }, [carregarDados]);

  const descartarRascunho = useCallback(
    async (vistoriaId: string | null) => {
      if (!agenteId) return;
      await rascunhoService.descartar(agenteId, vistoriaId);
      setRascunhos((atuais) => atuais.filter((r) => r.vistoriaId !== vistoriaId));
    },
    [agenteId]
  );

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
    rascunhos,
    descartarRascunho,
  };
};

