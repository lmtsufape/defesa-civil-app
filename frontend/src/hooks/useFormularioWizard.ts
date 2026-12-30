import { RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIonRouter, useIonToast } from '@ionic/react';
import { App } from '@capacitor/app';
import {
  ETAPAS_FORMULARIO,
  FormularioVistoria as FormularioVistoriaEntity,
  FORMULARIO_INICIAL_VAZIO,
} from '@/domain/entities';
import { ErrosEtapa, primeiraEtapaComErro, validarEtapa } from '@/domain/useCases';
import { isApiError, mensagemParaAgente, reportarErro } from '@/data';
import {
  envioFormularioService,
  formularioService,
  mapearErrosBackend,
  rascunhoService,
} from '@/services';

/** Espera entre a última alteração e o salvamento do rascunho. */
const ATRASO_RASCUNHO_MS = 600;

/**
 * Gerencia o estado e a navegação em etapas do formulário de vistoria:
 * carregamento para edição, rascunho automático, validação por etapa, envio
 * online/offline e mapeamento de erros 422 do backend.
 *
 * Rascunho: tudo o que o agente preenche é salvo no aparelho enquanto ele
 * digita e no instante em que o app vai para segundo plano (abrir a câmera
 * faz isso, e o Android pode encerrar o app nessa hora). Ao reabrir o mesmo
 * formulário, ele continua de onde parou.
 */
export const useFormularioWizard = (
  id: string | undefined,
  contentRef: RefObject<HTMLIonContentElement | null>,
  agenteId: string | undefined
) => {
  const router = useIonRouter();
  const [presentToast] = useIonToast();
  const [etapaAtual, setEtapaAtual] = useState(1);
  const [dadosFormulario, setDadosFormulario] = useState<FormularioVistoriaEntity>(
    FORMULARIO_INICIAL_VAZIO
  );
  const [erros, setErros] = useState<ErrosEtapa>({});
  const [isSalvando, setIsSalvando] = useState(false);
  // Começa carregando: antes de mostrar o formulário verifica se há rascunho.
  const [isLoading, setIsLoading] = useState(true);
  const [showConcluido, setShowConcluido] = useState(false);
  const [idVistoriaCriada, setIdVistoriaCriada] = useState<string | null>(null);

  const avisar = useCallback(
    (message: string, color: 'success' | 'warning' | 'danger') =>
      presentToast({ message, color, duration: 3500, position: 'top' }),
    [presentToast]
  );

  const vistoriaId = id ?? null;
  /** Só salva rascunho depois que o agente alterou algo (abrir e fechar não cria rascunho). */
  const alteradoRef = useRef(false);
  /** Depois do envio, o rascunho já foi descartado e não pode ser recriado. */
  const finalizadoRef = useRef(false);
  const estadoRef = useRef({ dados: dadosFormulario, etapa: etapaAtual });
  estadoRef.current = { dados: dadosFormulario, etapa: etapaAtual };

  const salvarRascunho = useCallback(async () => {
    if (!agenteId || !alteradoRef.current || finalizadoRef.current) return;
    const { dados, etapa } = estadoRef.current;
    try {
      await rascunhoService.salvar(agenteId, vistoriaId, etapa, dados);
    } catch (e) {
      console.warn('Não foi possível salvar o rascunho do formulário.', e);
      reportarErro(e, { etapa: 'salvar-rascunho' });
    }
  }, [agenteId, vistoriaId]);

  /**
   * Enquanto o formulário está aberto, a fila não envia a versão antiga desta
   * vistoria (enviaria por cima da correção, ou criaria uma duplicata). Os
   * dados só são lidos depois da reserva: se a fila estava enviando a vistoria
   * neste instante, a tela já abre com o resultado desse envio.
   */
  const [reservado, setReservado] = useState(false);
  const liberarReservaRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    let ativo = true;
    let liberar: () => void = () => undefined;
    envioFormularioService
      .reservarParaEdicao(vistoriaId)
      .then((l) => {
        if (!ativo) return l();
        liberar = l;
        liberarReservaRef.current = l;
      })
      .catch((e) => console.warn('Não foi possível reservar a vistoria para edição.', e))
      .finally(() => {
        if (ativo) setReservado(true);
      });
    return () => {
      ativo = false;
      liberar();
    };
  }, [vistoriaId]);

  const carregarDados = useCallback(async () => {
    if (!agenteId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const rascunho = await rascunhoService.obter(agenteId, vistoriaId).catch((e) => {
        console.warn('Não foi possível ler o rascunho do formulário.', e);
        reportarErro(e, { etapa: 'ler-rascunho' });
        return null;
      });
      if (rascunho) {
        setDadosFormulario(rascunho.formulario);
        setEtapaAtual(Math.min(Math.max(1, rascunho.etapa), ETAPAS_FORMULARIO.length));
        if (id) setIdVistoriaCriada(id);
        alteradoRef.current = true;
        avisar('Rascunho restaurado: continue de onde parou.', 'success');
        return;
      }
      if (!id) return;

      const form = await formularioService.obterPorVistoriaId(id);
      if (form) {
        setDadosFormulario(form);
        setIdVistoriaCriada(id);
      } else {
        avisar('Não foi possível carregar os dados para edição.', 'danger');
      }
    } catch (e) {
      console.error(e);
      avisar('Erro ao carregar os dados da vistoria.', 'danger');
    } finally {
      setIsLoading(false);
    }
  }, [id, vistoriaId, agenteId, avisar]);

  useEffect(() => {
    if (reservado) carregarDados();
  }, [carregarDados, reservado]);

  // Salva o rascunho logo depois de cada alteração (dados ou etapa).
  useEffect(() => {
    if (!alteradoRef.current) return;
    const timer = setTimeout(() => void salvarRascunho(), ATRASO_RASCUNHO_MS);
    return () => clearTimeout(timer);
  }, [dadosFormulario, etapaAtual, salvarRascunho]);

  // Salva na hora em que o app vai para segundo plano (câmera, ligação...) e
  // ao sair da tela, sem esperar o atraso acima.
  useEffect(() => {
    const listener = App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) void salvarRascunho();
    }).catch(() => null);
    return () => {
      void listener.then((h) => h?.remove());
      void salvarRascunho();
    };
  }, [salvarRascunho]);

  const totalEtapas = useMemo(() => ETAPAS_FORMULARIO.length, []);
  const infoEtapaAtual = useMemo(
    () => ETAPAS_FORMULARIO[etapaAtual - 1],
    [etapaAtual]
  );
  const estaNaPrimeiraEtapa = etapaAtual === 1;
  const estaNaUltimaEtapa = etapaAtual === totalEtapas;

  const handleFechar = () => {
    if (alteradoRef.current && !finalizadoRef.current) {
      void salvarRascunho();
      avisar('Vistoria guardada como rascunho. Continue pela tela inicial.', 'success');
    }
    router.push('/home', 'root', 'replace');
  };

  const handleVoltar = () => {
    if (estaNaPrimeiraEtapa) {
      handleFechar();
      return;
    }
    setErros({});
    setEtapaAtual((e) => Math.max(1, e - 1));
    contentRef.current?.scrollToTop(400);
  };

  const irParaEtapaComErros = (etapa: number, novosErros: ErrosEtapa) => {
    setEtapaAtual(etapa);
    setErros(novosErros);
  };

  const enviarFormulario = async () => {
    const pendente = primeiraEtapaComErro(dadosFormulario);
    if (pendente) {
      irParaEtapaComErros(pendente.etapa, pendente.erros);
      avisar('Corrija os campos destacados antes de concluir.', 'warning');
      return;
    }

    setIsSalvando(true);
    try {
      const { enviado, id: idRetornado, motivoFila } = await envioFormularioService.enviar(
        dadosFormulario,
        idVistoriaCriada,
        agenteId
      );

      // Os dados já estão no servidor ou na fila: o rascunho não é mais
      // necessário, e a fila já pode enviar a nova versão.
      finalizadoRef.current = true;
      liberarReservaRef.current();
      if (agenteId) {
        void rascunhoService.descartar(agenteId, vistoriaId).catch((e) =>
          console.warn('Não foi possível apagar o rascunho enviado.', e)
        );
      }
      if (enviado) {
        avisar('Formulário enviado com sucesso!', 'success');
      } else if (motivoFila === 'falha-servidor') {
        avisar('O servidor não conseguiu salvar agora. A vistoria ficou guardada e será reenviada automaticamente.', 'warning');
      } else {
        avisar('Sem conexão: o formulário foi salvo e será enviado quando houver internet.', 'warning');
      }

      if (idRetornado) {
        setIdVistoriaCriada(idRetornado);
        setShowConcluido(true);
      } else {
        router.push('/home', 'root', 'replace');
      }
    } catch (e) {
      const errosBackend = isApiError(e) && e.status === 422 ? mapearErrosBackend(e.errors) : null;
      if (errosBackend) {
        irParaEtapaComErros(errosBackend.etapa, errosBackend.erros);
        avisar('O servidor recusou alguns campos. Verifique os campos destacados.', 'danger');
      } else {
        console.warn('Falha ao enviar o formulário.', e);
        avisar(isApiError(e) ? mensagemParaAgente(e) : 'Não foi possível enviar o formulário.', 'danger');
      }
    } finally {
      setIsSalvando(false);
    }
  };

  const handleProxima = async () => {
    const novosErros = validarEtapa(etapaAtual, dadosFormulario);
    if (Object.keys(novosErros).length > 0) {
      setErros(novosErros);
      return;
    }

    setErros({});

    if (estaNaUltimaEtapa) {
      await enviarFormulario();
      return;
    }

    setEtapaAtual((e) => Math.min(totalEtapas, e + 1));
    contentRef.current?.scrollToTop(400);
  };

  const atualizarSecao =
    <K extends keyof FormularioVistoriaEntity>(secao: K) =>
      (novos: FormularioVistoriaEntity[K]) => {
        alteradoRef.current = true;
        setDadosFormulario((anterior) => ({ ...anterior, [secao]: novos }));
        if (Object.keys(erros).length > 0) {
          setErros({});
        }
      };

  const handleVisualizarDocumento = () => {
    if (idVistoriaCriada) {
      router.push(`/visualizacao-vistoria/${idVistoriaCriada}`, 'forward', 'push');
    }
  };

  const handleVoltarHomeConcluido = () => {
    router.push('/home', 'root', 'replace');
  };

  return {
    etapaAtual,
    totalEtapas,
    infoEtapaAtual,
    estaNaPrimeiraEtapa,
    estaNaUltimaEtapa,
    dadosFormulario,
    erros,
    isSalvando,
    isLoading,
    showConcluido,
    handleFechar,
    handleVoltar,
    handleProxima,
    atualizarSecao,
    handleVisualizarDocumento,
    handleVoltarHomeConcluido,
  };
};