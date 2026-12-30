import { PapelAssinatura, SituacaoVistoria, Vistoria } from '@/domain/entities';
import { ApiError, apiClient, isApiError, obterLocalizacaoAtual } from '@/data';
import { networkAdapter } from '@/sync';
import { mapearFormularioParaVistoria, mapearSituacao } from './mappers/formularioRespostaMapper';
import { extrairData } from './mappers/respostaApi';
import { salvarFormularioNoCache } from './formularioCache';

export interface DadosAssinante {
  cargo?: string;
  matricula?: string;
}

const erroSemConexao: ApiError = {
  message: 'Sem conexão: conecte-se à internet para assinar.',
  status: 0,
  code: 'ASSINATURA_OFFLINE',
};

/**
 * Assinatura da vistoria. Só com internet: é o servidor que confere a senha,
 * registra data, hora e local, e lacra os dados (código verificador + hash).
 * Depois disso a vistoria não pode mais ser alterada, só retificada.
 */
export class AssinaturaService {
  async assinar(
    vistoriaId: string,
    senha: string,
    assinante: DadosAssinante = {},
    papel: PapelAssinatura = 'analista_tecnico'
  ): Promise<SituacaoVistoria> {
    if (vistoriaId.startsWith('fila-')) {
      throw {
        message: 'A vistoria ainda não chegou ao servidor. Aguarde o envio para assinar.',
        status: 409,
      } as ApiError;
    }
    if (!networkAdapter.isOnline()) throw erroSemConexao;

    const local = await obterLocalizacaoAtual();
    const resposta = await apiClient.post<{ formulario?: Record<string, unknown> }>(
      `/formularios/${encodeURIComponent(vistoriaId)}/assinar`,
      {
        password: senha,
        papel,
        cargo: assinante.cargo || undefined,
        matricula: assinante.matricula || undefined,
        latitude: local?.latitude,
        longitude: local?.longitude,
      },
      { timeoutMs: 20_000 }
    );

    const formulario = resposta?.formulario;
    if (!formulario || typeof formulario !== 'object') {
      throw { message: 'Resposta inválida ao assinar a vistoria.', status: 500 } as ApiError;
    }
    // A tela e a Home passam a mostrar a vistoria assinada também sem internet.
    await salvarFormularioNoCache(vistoriaId, formulario);
    return mapearSituacao(formulario);
  }

  /**
   * Fila do administrador: vistorias de outros agentes já assinadas,
   * aguardando homologação. Só com internet (a homologação também é).
   */
  async listarPendentesDeHomologacao(): Promise<Vistoria[]> {
    if (!networkAdapter.isOnline()) throw { message: SEM_CONEXAO_FILA, status: 0 } as ApiError;
    const lista = extrairData(await apiClient.get<unknown>('/homologacoes/pendentes', { timeoutMs: 10_000 }));
    if (!Array.isArray(lista)) return [];
    const vistorias: Vistoria[] = [];
    for (const formulario of lista) {
      if (!formulario || typeof formulario !== 'object' || formulario.id == null) continue;
      const id = String(formulario.id);
      // O documento abre na hora, sem esperar a internet de novo.
      await salvarFormularioNoCache(id, formulario as Record<string, unknown>);
      const vistoria = mapearFormularioParaVistoria(formulario, { id });
      if (vistoria) vistorias.push(vistoria);
    }
    return vistorias;
  }
}

export const assinaturaService = new AssinaturaService();

const SEM_CONEXAO_FILA = 'Sem conexão: conecte-se à internet para ver as vistorias a homologar.';

/** Frase para a fila de homologação que não carregou. */
export const mensagemErroFilaHomologacao = (erro: unknown): string =>
  isApiError(erro) && erro.status === 0
    ? SEM_CONEXAO_FILA
    : 'Não foi possível carregar as vistorias a homologar. Tente novamente.';

/** Frase para o agente quando a assinatura falha. */
export const mensagemErroAssinatura = (erro: unknown): string => {
  if (isApiError(erro)) {
    if (erro.status === 0) return erroSemConexao.message;
    // Senha incorreta (422), já assinada (409), vistoria de outro agente (403/404):
    // o servidor manda uma frase pronta.
    if (erro.status >= 400 && erro.status < 500 && erro.message) return erro.message;
  }
  return 'Não foi possível assinar agora. Tente novamente.';
};
