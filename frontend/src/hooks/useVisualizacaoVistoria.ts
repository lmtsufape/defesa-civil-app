import { useCallback, useEffect, useState } from 'react';
import { useIonToast } from '@ionic/react';
import { FormularioVistoria, FORMULARIO_INICIAL_VAZIO, SituacaoVistoria } from '@/domain/entities';
import { assinaturaService, DadosAssinante, formularioService } from '@/services';

/**
 * Carrega os dados completos de uma vistoria para visualização/impressão em PDF
 * e assina a vistoria (`assinante`: cargo e matrícula do agente logado).
 */
export const useVisualizacaoVistoria = (id: string | undefined, assinante: DadosAssinante = {}) => {
  const [dados, setDados] = useState<FormularioVistoria>(FORMULARIO_INICIAL_VAZIO);
  /** Situação e lacre da vistoria (`null` = desconhecida, ex: sem cache e sem internet). */
  const [situacao, setSituacao] = useState<SituacaoVistoria | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [presentToast] = useIonToast();

  const carregarDados = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const form = await formularioService.obterPorVistoriaId(id);
      if (form) {
        setDados(form);
        // Depois de obter: a busca na API grava a vistoria no cache, de onde vem a situação.
        setSituacao(await formularioService.obterSituacao(id));
      } else {
        presentToast({
          message: 'Não foi possível carregar os dados.',
          duration: 3000,
          color: 'danger',
          position: 'bottom',
        });
      }
    } catch (e) {
      console.error(e);
      presentToast({
        message: 'Erro ao carregar vistoria.',
        duration: 3000,
        color: 'danger',
        position: 'bottom',
      });
    } finally {
      setIsLoading(false);
    }
  }, [id, presentToast]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const { cargo, matricula } = assinante;
  /** Assina com a senha do agente. Lança o erro para a tela mostrar o motivo. */
  const assinar = useCallback(
    async (senha: string) => {
      if (!id) return;
      setSituacao(await assinaturaService.assinar(id, senha, { cargo, matricula }));
    },
    [id, cargo, matricula]
  );

  /**
   * Homologação pelo administrador, com a senha dele. Sem cargo: o servidor
   * registra o papel de chefia. Lança o erro para a tela mostrar o motivo.
   */
  const homologar = useCallback(
    async (senha: string) => {
      if (!id) return;
      setSituacao(await assinaturaService.assinar(id, senha, {}, 'chefia_gerente'));
    },
    [id]
  );

  return { dados, situacao, isLoading, assinar, homologar };
};

