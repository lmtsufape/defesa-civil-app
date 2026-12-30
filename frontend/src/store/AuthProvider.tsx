import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { useIonToast } from '@ionic/react';
import { authService, TrocaSenha } from '@/services/AuthService';
import { definirAgenteMonitorado, setUnauthorizedHandler } from '@/data';
import { Credenciais, Usuario } from '@/domain/entities';
import { networkAdapter } from '@/sync';
import { AuthContext, AuthContextValue, OrigemSessao } from './authContext';

/** O que, vindo do servidor, muda o que o app mostra ou libera. */
const mudouNoServidor = (salvo: Usuario, atual: Usuario): boolean =>
  salvo.id !== atual.id ||
  salvo.nome !== atual.nome ||
  salvo.perfil !== atual.perfil ||
  salvo.deveTrocarSenha !== atual.deveTrocarSenha;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isRestaurando, setIsRestaurando] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [statusSessao, setStatusSessao] = useState<'online' | 'offline' | 'indefinido'>('indefinido');
  const [origemSessao, setOrigemSessao] = useState<OrigemSessao>(null);

  const [presentToast] = useIonToast();
  /** Durante o logout o `POST /logout` pode responder 401; não é "sessão expirada". */
  const saindoRef = useRef(false);

  // Erros registrados levam só o id do agente logado (nunca nome ou e-mail).
  const usuarioId = usuario?.id ?? null;
  useEffect(() => {
    definirAgenteMonitorado(usuarioId);
  }, [usuarioId]);

  // Token expirado/revogado (401): encerra a sessão local e o `RotaProtegida`
  // leva ao login. A fila offline NÃO é apagada — é enviada após o novo login.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (saindoRef.current || !authService.tokenAtual()) return;
      void authService.limparSessaoLocal();
      setUsuario(null);
      setToken(null);
      setOrigemSessao(null);
      presentToast({
        message:
          'Sua sessão expirou. Entre novamente; as vistorias pendentes serão enviadas após o login.',
        color: 'warning',
        duration: 6000,
        position: 'top',
      });
    });
    return () => setUnauthorizedHandler(null);
  }, [presentToast]);

  // Abertura do app: restaura a sessão salva (SQLite) e, se houver internet,
  // atualiza os dados do usuário.
  useEffect(() => {
    let ativo = true;
    const inicializar = async () => {
      const sessao = await authService.restaurarSessao();
      if (!ativo) return;
      if (sessao) {
        setUsuario(sessao.usuario);
        setToken(sessao.token);
        setOrigemSessao('restaurada');
      }
      setIsRestaurando(false);

      const s = await networkAdapter.refreshStatus();
      if (!ativo) return;
      setStatusSessao(s);
      if (sessao && s === 'online') {
        try {
          const atualizado = await authService.me();
          if (ativo && mudouNoServidor(sessao.usuario, atualizado)) {
            setUsuario(atualizado);
          }
        } catch {
          /* continua com o usuário salvo */
        }
      }
    };
    void inicializar();
    const cancelarRede = networkAdapter.subscribe((s) => setStatusSessao(s));
    return () => {
      ativo = false;
      cancelarRede();
    };
  }, []);

  const login = useCallback(async ({ email, senha }: Credenciais) => {
    setIsLoading(true);
    try {
      const resposta = await authService.login(email, senha);
      setUsuario(resposta.user);
      setToken(resposta.token);
      setOrigemSessao(resposta.origem);
      setStatusSessao(networkAdapter.status());
    } catch (err) {
      await authService.limparSessaoLocal();
      setUsuario(null);
      setToken(null);
      setOrigemSessao(null);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    saindoRef.current = true;
    try {
      await authService.logout(token);
    } finally {
      saindoRef.current = false;
      setUsuario(null);
      setToken(null);
      setOrigemSessao(null);
      setIsLoading(false);
    }
  }, [token]);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const atualizado = await authService.me();
      setUsuario(atualizado);
    } catch {
      /* ignora */
    }
  }, [token]);

  const trocarSenha = useCallback(async (troca: TrocaSenha) => {
    setUsuario(await authService.trocarSenha(troca));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      usuario,
      token,
      isAutenticado: !!usuario && !!token,
      isRestaurando,
      isLoading,
      statusSessao,
      origemSessao,
      login,
      logout,
      refreshUser,
      trocarSenha,
    }),
    [usuario, token, isRestaurando, isLoading, statusSessao, origemSessao, login, logout, refreshUser, trocarSenha]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
