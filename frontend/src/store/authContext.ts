import { createContext } from 'react';
import { Credenciais, Usuario } from '@/domain/entities';
import type { TrocaSenha } from '@/services/AuthService';

export type { Usuario, Credenciais };

/**
 * De onde veio a sessão atual do usuário:
 * - `restaurada`: app abriu e já havia uma sessão salva localmente (nenhum login novo nesta execução).
 * - `online`: login mais recente foi validado contra a API.
 * - `offline`: login mais recente foi aceito via credencial offline (sem conexão com a API).
 * - `null`: nenhuma sessão ativa (ex: logout, ou app nunca autenticado neste dispositivo).
 */
export type OrigemSessao = 'restaurada' | 'online' | 'offline' | null;

export interface AuthContextValue {
  usuario: Usuario | null;
  token: string | null;
  isAutenticado: boolean;
  /** `true` enquanto a sessão salva no aparelho é lida (só na abertura do app). */
  isRestaurando: boolean;
  isLoading: boolean;
  statusSessao: 'online' | 'offline' | 'indefinido';
  origemSessao: OrigemSessao;
  login: (credenciais: Credenciais) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /** Troca a senha do usuário logado. Lança o erro para a tela mostrar o motivo. */
  trocarSenha: (troca: TrocaSenha) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
