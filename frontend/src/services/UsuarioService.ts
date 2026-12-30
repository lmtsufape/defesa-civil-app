import { ContaUsuario, NovaConta } from '@/domain/entities';
import { ApiError, apiClient, isApiError } from '@/data';
import { extrairData } from './mappers/respostaApi';
import { mapearUsuario } from './mappers/usuarioMapper';

const mapearConta = (raw: unknown): ContaUsuario | null => {
  const usuario = mapearUsuario(raw);
  if (!usuario) return null;
  return { ...usuario, ativo: (raw as { ativo?: unknown }).ativo !== false };
};

const contaDaResposta = (resposta: { usuario?: unknown } | null): ContaUsuario => {
  const conta = mapearConta(resposta?.usuario);
  if (!conta) throw { message: 'Resposta inválida do servidor.', status: 500 } as ApiError;
  return conta;
};

const caminho = (id: string, acao: string) => `/usuarios/${encodeURIComponent(id)}/${acao}`;

/**
 * Gestão das contas pelo administrador (`/usuarios`). Só com internet: é o
 * servidor que cria, desativa e redefine as contas; nada fica na fila.
 */
export class UsuarioService {
  async listar(): Promise<ContaUsuario[]> {
    const lista = extrairData(await apiClient.get<unknown>('/usuarios', { timeoutMs: 10_000 }));
    if (!Array.isArray(lista)) return [];
    return lista.map(mapearConta).filter((c): c is ContaUsuario => !!c);
  }

  async cadastrar({ nome, email, senha, perfil }: NovaConta): Promise<ContaUsuario> {
    return contaDaResposta(
      await apiClient.post<{ usuario?: unknown }>('/usuarios', { name: nome, email, password: senha, perfil })
    );
  }

  async desativar(id: string): Promise<ContaUsuario> {
    return contaDaResposta(await apiClient.post<{ usuario?: unknown }>(caminho(id, 'desativar')));
  }

  async reativar(id: string): Promise<ContaUsuario> {
    return contaDaResposta(await apiClient.post<{ usuario?: unknown }>(caminho(id, 'reativar')));
  }

  /** Senha temporária para quem esqueceu a sua: a pessoa troca no próximo acesso. */
  async redefinirSenha(id: string, novaSenha: string): Promise<ContaUsuario> {
    return contaDaResposta(
      await apiClient.post<{ usuario?: unknown }>(caminho(id, 'redefinir-senha'), { nova_senha: novaSenha })
    );
  }
}

export const usuarioService = new UsuarioService();

export interface ErrosCadastroConta {
  nome?: string;
  email?: string;
  senha?: string;
  geral?: string;
}

const SEM_CONEXAO = 'Sem conexão: conecte-se à internet para gerenciar usuários.';

/**
 * Erros do cadastro por campo. As frases vêm do servidor, que as escreve em
 * português para estes campos; o resto vira uma frase genérica.
 */
export const errosCadastroConta = (erro: unknown): ErrosCadastroConta => {
  if (isApiError(erro)) {
    if (erro.status === 0) return { geral: SEM_CONEXAO };
    if (erro.status === 422 && erro.errors) {
      const campos: ErrosCadastroConta = {
        nome: erro.errors.name?.[0],
        email: erro.errors.email?.[0],
        senha: erro.errors.password?.[0],
      };
      if (campos.nome || campos.email || campos.senha) return campos;
    }
  }
  return { geral: 'Não foi possível cadastrar agora. Tente novamente.' };
};

/** Frase para desativar, reativar ou redefinir senha que deu errado. */
export const mensagemErroGestao = (erro: unknown): string => {
  if (isApiError(erro)) {
    if (erro.status === 0) return SEM_CONEXAO;
    // Ex: "Você não pode desativar a sua própria conta." (frases do servidor, em português).
    if (erro.status === 403 && erro.message) return erro.message;
    if (erro.status === 422) return erro.errors?.nova_senha?.[0] ?? 'Confira os dados informados.';
    if (erro.status === 404) return 'Usuário não encontrado. Atualize a lista.';
  }
  return 'Não foi possível concluir agora. Tente novamente.';
};
