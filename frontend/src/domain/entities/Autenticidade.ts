import { StatusVistoria } from './Vistoria';

export type PapelAssinatura = 'analista_tecnico' | 'chefia_gerente';

/** Uma assinatura registrada no servidor (quem, quando e com qual papel). */
export interface AssinaturaVistoria {
  papel: PapelAssinatura;
  nomeAssinante: string;
  cargo: string;
  matricula: string;
  assinadoEm: Date;
}

/**
 * Lacre de uma vistoria assinada: o servidor gera o código verificador e o
 * hash dos dados no momento da assinatura do analista.
 */
export interface Autenticidade {
  /** Ex: `DC-2026-K7QP-3MZX`. Qualquer pessoa confere a vistoria por ele. */
  codigoVerificador: string;
  /** Endereço de conferência pública (vai no QR code do PDF). */
  validacaoUrl: string;
  assinadoEm: Date;
  assinaturas: AssinaturaVistoria[];
}

/** Situação da vistoria para a tela do documento. */
export interface SituacaoVistoria {
  status: StatusVistoria;
  /** Número oficial; vazio enquanto a vistoria só está no aparelho. */
  protocolo: string;
  /** `null` enquanto não foi assinada. */
  autenticidade: Autenticidade | null;
  /** Quem fez a vistoria. Ausente na fila do aparelho, que é sempre do agente logado. */
  donoId?: string;
  autorNome?: string;
}
