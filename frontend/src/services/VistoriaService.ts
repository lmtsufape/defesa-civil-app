import { Vistoria, ContagemVistorias, IVistoriaRepository } from '@/domain';
import { isApiError } from '@/data';
import { contarVistoriasPorStatus } from '@/domain/useCases';
import { networkAdapter, syncEngine, SyncResult } from '@/sync';
import { formularioService } from './FormularioService';

export interface IVistoriaService extends IVistoriaRepository {
  sincronizar(): Promise<SyncResult>;
  itensPendentesSincronia(): Promise<number>;
}

export class VistoriaService implements IVistoriaService {
  private async tentarApi<T>(fn: () => Promise<T>, fallback: () => Promise<T>): Promise<{ data: T; fromApi: boolean }> {
    const online = networkAdapter.isOnline();
    if (online) {
      try {
        return { data: await fn(), fromApi: true };
      } catch (e) {
        if (isApiError(e) && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) {
          throw e;
        }
      }
    }
    return { data: await fallback(), fromApi: false };
  }

  /**
   * Lista da Home: formulários já enviados (`GET /formularios`, ou o cache
   * local quando offline) + os que ainda estão na fila aguardando envio.
   * Ordenada do mais recente para o mais antigo.
   *
   * `deTodosOsAgentes` (administrador): sem internet, mostra também as
   * vistorias dos outros agentes guardadas no aparelho. A fila continua só a
   * do agente logado.
   */
  async listarTodas(agenteId?: string, { deTodosOsAgentes = false } = {}): Promise<Vistoria[]> {
    const { data: enviados } = await this.tentarApi(
      () => formularioService.listarEnviados(),
      () => formularioService.listarEnviadosDoCache(deTodosOsAgentes ? undefined : agenteId)
    );
    const naFila = await formularioService.listarNaFila(agenteId);
    // O card da fila aparece no lugar do da vistoria que ele corrige, ou que
    // ele já criou num envio cuja resposta se perdeu (mesma chave de envio).
    const corrigidas = new Set(naFila.map((v) => v.corrigeVistoriaId).filter(Boolean));
    const chavesNaFila = new Set(naFila.map((v) => v.chaveEnvio).filter(Boolean));
    const semRepetidas = enviados.filter(
      (v) => !corrigidas.has(v.id) && !(v.chaveEnvio && chavesNaFila.has(v.chaveEnvio))
    );
    return [...naFila, ...semRepetidas].sort(
      (a, b) => b.dataCriacao.getTime() - a.dataCriacao.getTime()
    );
  }

  async listarPorAgente(agenteId: string): Promise<Vistoria[]> {
    return this.listarTodas(agenteId);
  }

  async contar(agenteId?: string): Promise<ContagemVistorias> {
    const lista = await this.listarTodas(agenteId);
    return contarVistoriasPorStatus(lista);
  }

  async itensPendentesSincronia(): Promise<number> {
    return syncEngine.pendentes();
  }

  /** Processa a fila offline inteira e recarrega a lista. */
  async sincronizar(): Promise<SyncResult> {
    const resultado = await syncEngine.sincronizar();
    if (resultado.sucessos > 0) {
      try {
        await this.listarTodas();
      } catch {
        /* a lista local continua válida */
      }
    }
    return resultado;
  }
}

export const vistoriaService = new VistoriaService();
