import { ContagemVistorias, Vistoria } from '@/domain/entities';

export interface IVistoriaRepository {
  listarTodas(agenteId?: string, opcoes?: { deTodosOsAgentes?: boolean }): Promise<Vistoria[]>;
  listarPorAgente(agenteId: string): Promise<Vistoria[]>;
  contar(agenteId?: string): Promise<ContagemVistorias>;
}

