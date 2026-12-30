import { ContagemVistorias, StatusVistoria, Vistoria } from '@/domain/entities';

/** Totais por status, usados nos contadores do topo da Home. */
export const contarVistoriasPorStatus = (lista: Vistoria[]): ContagemVistorias =>
  lista.reduce<ContagemVistorias>(
    (acc, v) => {
      if (v.status === StatusVistoria.PENDENTE) acc.pendentes++;
      else if (v.status === StatusVistoria.ENVIADA) acc.enviadas++;
      else acc.assinadas++;
      acc.total++;
      return acc;
    },
    { pendentes: 0, enviadas: 0, assinadas: 0, total: 0 }
  );
