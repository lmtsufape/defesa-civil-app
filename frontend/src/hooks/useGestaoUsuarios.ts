import { useCallback, useEffect, useState } from 'react';
import { ContaUsuario, NovaConta } from '@/domain/entities';
import { mensagemErroGestao, usuarioService } from '@/services';

const porNome = (a: ContaUsuario, b: ContaUsuario) => a.nome.localeCompare(b.nome, 'pt-BR');

/**
 * Lista de contas da tela de gestão e as ações do administrador sobre elas.
 * As ações lançam o erro para a tela mostrar o motivo; a lista só muda
 * depois que o servidor confirma.
 */
export const useGestaoUsuarios = () => {
  const [contas, setContas] = useState<ContaUsuario[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  /** Motivo de a lista não ter carregado (ex: sem internet). */
  const [erroLista, setErroLista] = useState<string>();

  const carregar = useCallback(async () => {
    setIsLoading(true);
    setErroLista(undefined);
    try {
      setContas((await usuarioService.listar()).sort(porNome));
    } catch (e) {
      setErroLista(mensagemErroGestao(e));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const substituir = (conta: ContaUsuario) =>
    setContas((atuais) => atuais.map((c) => (c.id === conta.id ? conta : c)));

  const cadastrar = useCallback(async (nova: NovaConta) => {
    const conta = await usuarioService.cadastrar(nova);
    setContas((atuais) => [...atuais, conta].sort(porNome));
    return conta;
  }, []);

  const desativar = useCallback(async (id: string) => substituir(await usuarioService.desativar(id)), []);
  const reativar = useCallback(async (id: string) => substituir(await usuarioService.reativar(id)), []);
  const redefinirSenha = useCallback(
    async (id: string, novaSenha: string) => substituir(await usuarioService.redefinirSenha(id, novaSenha)),
    []
  );

  return { contas, isLoading, erroLista, recarregar: carregar, cadastrar, desativar, reativar, redefinirSenha };
};
