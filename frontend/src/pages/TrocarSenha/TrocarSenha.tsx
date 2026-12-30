import { useState } from 'react';
import { IonContent, IonPage, useIonRouter, useIonToast } from '@ionic/react';
import { ErrosTrocaSenhaForm, TrocaSenhaForm } from '@/components';
import { errosTrocaSenha } from '@/services';
import { useAuthStore } from '@/store/useAuthStore';
import './TrocarSenha.css';

/**
 * Primeiro acesso (ou senha redefinida pelo administrador): a senha atual é
 * temporária e o servidor só libera o resto do app depois da troca.
 */
const TrocarSenha = () => {
  const router = useIonRouter();
  const [presentToast] = useIonToast();
  const { usuario, trocarSenha, logout } = useAuthStore();
  const [salvando, setSalvando] = useState(false);
  const [erros, setErros] = useState<ErrosTrocaSenhaForm>({});

  const handleTrocar = async (troca: { senhaAtual: string; novaSenha: string; confirmacao: string }) => {
    setSalvando(true);
    setErros({});
    try {
      await trocarSenha(troca);
      presentToast({ message: 'Senha alterada. Bem-vindo!', color: 'success', duration: 3000, position: 'top' });
      router.push('/home', 'root', 'replace');
    } catch (e) {
      setErros(errosTrocaSenha(e));
    } finally {
      setSalvando(false);
    }
  };

  const handleSair = async () => {
    await logout();
    router.push('/login', 'root', 'replace');
  };

  return (
    <IonPage className="trocar-senha-page">
      <IonContent scrollY className="trocar-senha-content">
        <main className="trocar-senha-painel">
          <div className="trocar-senha-cabecalho">
            <h1 className="trocar-senha-cabecalho__titulo">Crie a sua senha</h1>
            <p className="trocar-senha-cabecalho__texto">
              {usuario?.nome ? `${usuario.nome}, a` : 'A'} senha que você recebeu é temporária. Para
              continuar, crie uma senha só sua. É preciso estar conectado à internet.
            </p>
          </div>

          <TrocaSenhaForm
            rotuloSenhaAtual="Senha temporária"
            textoBotao="Salvar e continuar"
            isLoading={salvando}
            erros={erros}
            onTrocar={handleTrocar}
          />

          <button type="button" className="trocar-senha-sair" onClick={handleSair} disabled={salvando}>
            Sair e entrar com outra conta
          </button>
        </main>
      </IonContent>
    </IonPage>
  );
};

export default TrocarSenha;
