/**
 * - `vistoriador`: faz e assina as próprias vistorias.
 * - `administrador`: também cadastra os vistoriadores, vê todas as vistorias e homologa.
 */
export type PerfilUsuario = 'vistoriador' | 'administrador';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  cargo?: string;
  matricula?: string;
  perfil: PerfilUsuario;
  /**
   * Senha temporária, criada ou redefinida pelo administrador: até trocá-la, o
   * servidor só libera o perfil e o app só mostra a tela de troca de senha.
   */
  deveTrocarSenha: boolean;
}

export const ehAdministrador = (usuario: Pick<Usuario, 'perfil'> | null | undefined): boolean =>
  usuario?.perfil === 'administrador';

export const ROTULO_PERFIL: Record<PerfilUsuario, string> = {
  vistoriador: 'Vistoriador',
  administrador: 'Administrador',
};

/** Conta como o administrador a vê na gestão de usuários. */
export interface ContaUsuario extends Usuario {
  /** Desativada: não entra mais no app; as vistorias dela continuam no sistema. */
  ativo: boolean;
}

export interface NovaConta {
  nome: string;
  email: string;
  /** Temporária: a pessoa troca no primeiro acesso. */
  senha: string;
  perfil: PerfilUsuario;
}

/** Mesmo mínimo do servidor (`User::SENHA_MINIMA`). */
export const SENHA_MINIMA = 8;

export interface Credenciais {
  email: string;
  senha: string;
}
