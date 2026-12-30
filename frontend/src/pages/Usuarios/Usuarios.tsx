import { useState } from 'react';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonRouter,
  useIonToast,
} from '@ionic/react';
import { chevronBackOutline } from 'ionicons/icons';
import { Button, ConfirmModal, Input, Loading, LockIcon } from '@/components';
import { ContaUsuario, NovaConta, SENHA_MINIMA } from '@/domain/entities';
import { useGestaoUsuarios } from '@/hooks';
import { ErrosCadastroConta, errosCadastroConta, mensagemErroGestao } from '@/services';
import { useAuthStore } from '@/store/useAuthStore';
import ContaCard from './ContaCard';
import NovaContaForm from './NovaContaForm';
import './Usuarios.css';

type Acao = { tipo: 'desativar' | 'reativar' | 'redefinir'; conta: ContaUsuario };

const TEXTOS_ACAO = {
  desativar: {
    titulo: (nome: string) => `Desativar ${nome}?`,
    mensagem:
      'A pessoa sai do app em todos os aparelhos e não consegue mais entrar. As vistorias dela continuam no sistema, e você pode reativar a conta depois.',
    confirmar: 'Desativar',
    variante: 'danger' as const,
    sucesso: 'Conta desativada.',
  },
  reativar: {
    titulo: (nome: string) => `Reativar ${nome}?`,
    mensagem: 'A pessoa volta a entrar no app com a senha que já tinha.',
    confirmar: 'Reativar',
    variante: 'primary' as const,
    sucesso: 'Conta reativada.',
  },
  redefinir: {
    titulo: (nome: string) => `Redefinir a senha de ${nome}?`,
    mensagem:
      'Defina uma senha temporária e passe para a pessoa. Ela sai do app em todos os aparelhos e troca a senha no próximo acesso.',
    confirmar: 'Redefinir senha',
    variante: 'primary' as const,
    sucesso: 'Senha redefinida. Passe a senha temporária para a pessoa.',
  },
};

/** Gestão das contas, só para o administrador (a rota e o servidor conferem). */
const Usuarios = () => {
  const router = useIonRouter();
  const [presentToast] = useIonToast();
  const { usuario } = useAuthStore();
  const { contas, isLoading, erroLista, recarregar, cadastrar, desativar, reativar, redefinirSenha } =
    useGestaoUsuarios();

  const [cadastrando, setCadastrando] = useState(false);
  const [errosCadastro, setErrosCadastro] = useState<ErrosCadastroConta>({});
  // Trocar a `key` recria o formulário vazio depois de um cadastro.
  const [versaoFormulario, setVersaoFormulario] = useState(0);

  const [acao, setAcao] = useState<Acao | null>(null);
  const [executando, setExecutando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string>();
  const [senhaTemporaria, setSenhaTemporaria] = useState('');

  const voltar = () => {
    if (router.canGoBack()) router.goBack();
    else router.push('/perfil', 'root', 'replace');
  };

  const avisar = (message: string) =>
    presentToast({ message, color: 'success', duration: 4000, position: 'top' });

  const handleCadastrar = async (nova: NovaConta) => {
    setCadastrando(true);
    setErrosCadastro({});
    try {
      const conta = await cadastrar(nova);
      setVersaoFormulario((v) => v + 1);
      avisar(`Conta de ${conta.nome} criada. Passe a senha temporária; ela será trocada no primeiro acesso.`);
    } catch (e) {
      setErrosCadastro(errosCadastroConta(e));
    } finally {
      setCadastrando(false);
    }
  };

  const abrirAcao = (tipo: Acao['tipo']) => (conta: ContaUsuario) => {
    setErroAcao(undefined);
    setSenhaTemporaria('');
    setAcao({ tipo, conta });
  };

  const fecharAcao = () => {
    if (!executando) setAcao(null);
  };

  const confirmarAcao = async () => {
    if (!acao) return;
    setExecutando(true);
    setErroAcao(undefined);
    try {
      if (acao.tipo === 'desativar') await desativar(acao.conta.id);
      else if (acao.tipo === 'reativar') await reativar(acao.conta.id);
      else await redefinirSenha(acao.conta.id, senhaTemporaria);
      avisar(TEXTOS_ACAO[acao.tipo].sucesso);
      setAcao(null);
    } catch (e) {
      setErroAcao(mensagemErroGestao(e));
    } finally {
      setExecutando(false);
    }
  };

  const textos = acao ? TEXTOS_ACAO[acao.tipo] : null;

  return (
    <IonPage className="usuarios-page">
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={voltar} aria-label="Voltar">
              <IonIcon slot="icon-only" icon={chevronBackOutline} />
            </IonButton>
          </IonButtons>
          <IonTitle>Usuários</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="usuarios-content">
        <main className="usuarios">
          <section className="usuarios-secao">
            <h2 className="usuarios-secao__titulo">Cadastrar usuário</h2>
            <NovaContaForm
              key={versaoFormulario}
              isLoading={cadastrando}
              erros={errosCadastro}
              onCadastrar={handleCadastrar}
            />
          </section>

          <section className="usuarios-secao">
            <h2 className="usuarios-secao__titulo">Contas</h2>
            {isLoading ? (
              <Loading label="Carregando usuários..." size="md" color="orange" />
            ) : erroLista ? (
              <div className="usuarios-falha">
                <p className="usuarios-erro" role="alert">
                  {erroLista}
                </p>
                <Button variant="outline" onClick={() => void recarregar()}>
                  Tentar de novo
                </Button>
              </div>
            ) : (
              <div className="usuarios-lista">
                {contas.map((conta) => (
                  <ContaCard
                    key={conta.id}
                    conta={conta}
                    ehVoce={conta.id === usuario?.id}
                    onDesativar={abrirAcao('desativar')}
                    onReativar={abrirAcao('reativar')}
                    onRedefinirSenha={abrirAcao('redefinir')}
                  />
                ))}
              </div>
            )}
          </section>
        </main>

        <ConfirmModal
          isOpen={acao !== null}
          title={acao && textos ? textos.titulo(acao.conta.nome) : undefined}
          message={textos?.mensagem ?? ''}
          confirmLabel={textos?.confirmar}
          cancelLabel="Cancelar"
          confirmVariant={textos?.variante}
          isLoading={executando}
          confirmDisabled={acao?.tipo === 'redefinir' && senhaTemporaria.length < SENHA_MINIMA}
          onConfirm={confirmarAcao}
          onCancel={fecharAcao}
        >
          <div className="usuarios-modal">
            {acao?.tipo === 'redefinir' && (
              <Input
                type="password"
                label="Senha temporária"
                autoComplete="new-password"
                leftIcon={<LockIcon />}
                showPasswordToggle
                size="md"
                value={senhaTemporaria}
                helperText={`Pelo menos ${SENHA_MINIMA} caracteres.`}
                onChange={(e) => setSenhaTemporaria(e.target.value)}
                disabled={executando}
                autoFocus
              />
            )}
            {erroAcao && (
              <p className="usuarios-erro" role="alert">
                {erroAcao}
              </p>
            )}
          </div>
        </ConfirmModal>
      </IonContent>
    </IonPage>
  );
};

export default Usuarios;
