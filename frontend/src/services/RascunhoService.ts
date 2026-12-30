import { FORMULARIO_INICIAL_VAZIO, FormularioVistoria } from '@/domain/entities';
import { extrairFotosFormulario } from '@/domain/useCases';
import { ehFotoLocal, localDb, LocalRascunhoRow } from '@/data';

/**
 * Formulário em preenchimento, salvo no aparelho enquanto o agente digita.
 * Se o Android encerrar o app no meio (comum ao abrir a câmera em aparelhos
 * com pouca memória), o agente continua de onde parou.
 */
export interface Rascunho {
  /** `null` = vistoria nova; senão o id da vistoria em edição (ex: `fila-...`). */
  vistoriaId: string | null;
  etapa: number;
  formulario: FormularioVistoria;
  atualizadoEm: Date;
}

const chaveDe = (userId: string, vistoriaId: string | null): string =>
  `${userId}:${vistoriaId ?? 'novo'}`;

/**
 * O rascunho guarda o formulário exatamente como foi digitado (inclusive
 * valores ainda inválidos), então não passa pelos mappers da API. Ao ler,
 * completa com os padrões: um rascunho salvo por uma versão anterior do app
 * continua abrindo se o formulário ganhar campos novos.
 */
const mesclarComPadrao = (salvo: Record<string, unknown>): FormularioVistoria => {
  const secoes = Object.keys(FORMULARIO_INICIAL_VAZIO) as Array<keyof FormularioVistoria>;
  return secoes.reduce((formulario, secao) => {
    const valorSalvo = salvo[secao];
    return {
      ...formulario,
      [secao]: {
        ...FORMULARIO_INICIAL_VAZIO[secao],
        ...(valorSalvo && typeof valorSalvo === 'object' ? valorSalvo : {}),
      },
    };
  }, {} as FormularioVistoria);
};

const paraRascunho = (linha: LocalRascunhoRow): Rascunho => ({
  vistoriaId: linha.vistoriaId,
  etapa: linha.etapa,
  formulario: mesclarComPadrao(linha.payload),
  atualizadoEm: new Date(linha.updatedAt),
});

export class RascunhoService {
  async salvar(
    userId: string,
    vistoriaId: string | null,
    etapa: number,
    formulario: FormularioVistoria
  ): Promise<void> {
    const store = await localDb.rascunhos();
    await store.put({
      chave: chaveDe(userId, vistoriaId),
      userId,
      vistoriaId,
      etapa,
      payload: { ...formulario },
      updatedAt: Date.now(),
    });
  }

  async obter(userId: string, vistoriaId: string | null): Promise<Rascunho | null> {
    const store = await localDb.rascunhos();
    const linha = await store.get(chaveDe(userId, vistoriaId));
    return linha ? paraRascunho(linha) : null;
  }

  /** Rascunhos do agente, do mais recente para o mais antigo. */
  async listar(userId: string): Promise<Rascunho[]> {
    const store = await localDb.rascunhos();
    return (await store.getByUser(userId)).map(paraRascunho);
  }

  async descartar(userId: string, vistoriaId: string | null): Promise<void> {
    const store = await localDb.rascunhos();
    await store.delete(chaveDe(userId, vistoriaId));
  }

  /**
   * Fotos do aparelho usadas por algum rascunho (de qualquer agente), para a
   * limpeza de fotos sem uso não apagar as fotos de um formulário em andamento.
   * `exceto`: rascunho que não conta (o do formulário que acabou de ser enviado).
   */
  async referenciasFotosLocais(exceto?: { userId: string; vistoriaId: string | null }): Promise<string[]> {
    const store = await localDb.rascunhos();
    const chaveIgnorada = exceto ? chaveDe(exceto.userId, exceto.vistoriaId) : null;
    return (await store.getAll())
      .filter((linha) => linha.chave !== chaveIgnorada)
      .flatMap((linha) => extrairFotosFormulario(mesclarComPadrao(linha.payload)))
      .map((foto) => foto.url)
      .filter(ehFotoLocal);
  }
}

export const rascunhoService = new RascunhoService();
