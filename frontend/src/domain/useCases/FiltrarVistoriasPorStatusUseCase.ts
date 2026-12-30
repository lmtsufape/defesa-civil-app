import { Vistoria, StatusVistoria } from '@/domain/entities';

/** Abas da Home. "Assinadas" inclui as homologadas: as duas estão lacradas. */
export type FiltroStatus =
  | 'TODOS'
  | StatusVistoria.PENDENTE
  | StatusVistoria.ENVIADA
  | StatusVistoria.ASSINADA;

export const filtrarVistoriasPorStatus = (vistorias: Vistoria[], filtro: FiltroStatus): Vistoria[] => {
  if (filtro === 'TODOS') {
    return [...vistorias];
  }
  if (filtro === StatusVistoria.ASSINADA) {
    return vistorias.filter(
      (v) => v.status === StatusVistoria.ASSINADA || v.status === StatusVistoria.HOMOLOGADA
    );
  }
  return vistorias.filter((v) => v.status === filtro);
};
