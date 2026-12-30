export enum StatusVistoria {
  /** Ainda só no aparelho, na fila aguardando envio. */
  PENDENTE = 'PENDENTE',
  /** No servidor e ainda sem assinatura: o agente pode corrigir. */
  ENVIADA = 'ENVIADA',
  /** Assinada pelo analista: lacrada, só muda por retificação. */
  ASSINADA = 'ASSINADA',
  /** Assinada também pela chefia. */
  HOMOLOGADA = 'HOMOLOGADA',
}

/** Pendente (na fila) ou enviada sem assinatura: ainda pode ser corrigida pelo agente. */
export const podeEditarVistoria = (status: StatusVistoria): boolean =>
  status === StatusVistoria.PENDENTE || status === StatusVistoria.ENVIADA;

/**
 * O que o usuário pode fazer com a vistoria na tela do documento: o dono
 * corrige até assinar e assina; o administrador homologa a vistoria já
 * assinada de outro agente, nunca a própria. Ninguém altera a vistoria de
 * outro (o servidor também recusa). `status` nulo: situação desconhecida.
 */
export const acoesDaVistoria = (
  status: StatusVistoria | null,
  { ehDono, ehAdministrador }: { ehDono: boolean; ehAdministrador: boolean }
) => ({
  podeCorrigir: ehDono && status !== null && podeEditarVistoria(status),
  podeAssinar: ehDono && status === StatusVistoria.ENVIADA,
  podeHomologar: !ehDono && ehAdministrador && status === StatusVistoria.ASSINADA,
});

export interface Vistoria {
  id: string;
  nomeSolicitante: string;
  endereco: string;
  /** Número oficial gerado pelo servidor; vazio enquanto a vistoria não tem número. */
  protocolo: string;
  status: StatusVistoria;
  dataCriacao: Date;
  agenteResponsavelId?: string;
  /** Nome de quem fez a vistoria (o servidor manda na lista do administrador). */
  agenteResponsavelNome?: string;
  /**
   * Chave do envio que criou a vistoria. Liga um item da fila à vistoria que
   * ele já criou no servidor (envio cuja resposta se perdeu), para a Home não
   * mostrar as duas.
   */
  chaveEnvio?: string;
  /**
   * Item da fila com correções de uma vistoria já enviada: o id dela no
   * servidor. O card da fila aparece no lugar do card dela.
   */
  corrigeVistoriaId?: string;
  /**
   * Só para vistorias da fila offline que já falharam ao enviar:
   * - `tentando`: falha temporária, o app tenta de novo sozinho;
   * - `recusado`: o servidor recusou os dados (ex: 422); só reenvia pelo botão de sincronizar.
   */
  falhaEnvio?: { tipo: 'tentando' | 'recusado'; mensagem: string };
}

export interface ContagemVistorias {
  /** Na fila do aparelho. */
  pendentes: number;
  /** No servidor, aguardando a assinatura do analista. */
  enviadas: number;
  /** Assinadas ou homologadas. */
  assinadas: number;
  total: number;
}
