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
import { Button, ErrosTrocaSenhaForm, TrocaSenhaForm } from '@/components';
import { ehAdministrador, ROTULO_PERFIL } from '@/domain/entities';
import { errosTrocaSenha, TrocaSenha } from '@/services';
import { useAuthStore } from '@/store/useAuthStore';
import './Perfil.css';

/** Dados de quem está logado, troca da própria senha e, para o administrador, a gestão de usuários. */
const Perfil = () => {
  const router = useIonRouter();
  const [presentToast] = useIonToast();
  const { usuario, trocarSenha } = useAuthStore();
  const [salvando, setSalvando] = useState(false);
  const [erros, setErros] = useState<ErrosTrocaSenhaForm>({});
  // Trocar a `key` recria o formulário vazio depois de uma troca bem-sucedida.
  const [versaoFormulario, setVersaoFormulario] = useState(0);

  const voltar = () => {
    if (router.canGoBack()) router.goBack();
    else router.push('/home', 'root', 'replace');
  };

  const handleTrocar = async (troca: TrocaSenha) => {
    setSalvando(true);
    setErros({});
    try {
      await trocarSenha(troca);
      setVersaoFormulario((v) => v + 1);
      presentToast({
        message: 'Senha alterada. Os outros aparelhos em que você estava conectado foram desconectados.',
        color: 'success',
        duration: 4000,
        position: 'top',
      });
    } catch (e) {
      setErros(errosTrocaSenha(e));
    } finally {
      setSalvando(false);
    }
  };

  const nome = usuario?.nome || 'Agente';

  return (
    <IonPage className="perfil-page">
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={voltar} aria-label="Voltar">
              <IonIcon slot="icon-only" icon={chevronBackOutline} />
            </IonButton>
          </IonButtons>
          <IonTitle>Meu perfil</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="perfil-content">
        <main className="perfil">
          <section className="perfil-cartao">
            <div className="perfil-cartao__avatar" aria-hidden="true">
              {nome.charAt(0).toUpperCase()}
            </div>
            <div className="perfil-cartao__dados">
              <h1 className="perfil-cartao__nome">{nome}</h1>
              <p className="perfil-cartao__email">{usuario?.email}</p>
              <span className="perfil-cartao__perfil">{ROTULO_PERFIL[usuario?.perfil ?? 'vistoriador']}</span>
            </div>
          </section>

          {ehAdministrador(usuario) && (
            <section className="perfil-secao">
              <h2 className="perfil-secao__titulo">Administração</h2>
              <p className="perfil-secao__texto">
                Cadastre os vistoriadores, desative contas e redefina senhas esquecidas.
              </p>
              <Button variant="secondary" fullWidth onClick={() => router.push('/usuarios', 'forward', 'push')}>
                Gerenciar usuários
              </Button>
            </section>
          )}

          <section className="perfil-secao">
            <h2 className="perfil-secao__titulo">Trocar senha</h2>
            <p className="perfil-secao__texto">
              É preciso estar conectado à internet. Os outros aparelhos em que você estiver conectado serão
              desconectados.
            </p>
            <TrocaSenhaForm key={versaoFormulario} isLoading={salvando} erros={erros} onTrocar={handleTrocar} />
          </section>
        </main>
      </IonContent>
    </IonPage>
  );
};

export default Perfil;
