import { useCallback, useState } from 'react';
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
  useIonViewWillEnter,
} from '@ionic/react';
import { chevronBackOutline } from 'ionicons/icons';
import { Button, Loading, VistoriaCard } from '@/components';
import { Vistoria } from '@/domain/entities';
import { assinaturaService, mensagemErroFilaHomologacao } from '@/services';
import './Homologacoes.css';

/**
 * Fila do administrador: vistorias de outros agentes já assinadas,
 * aguardando homologação (as mais antigas primeiro). Recarrega ao voltar de
 * uma vistoria, para a homologada sair da lista.
 */
const Homologacoes = () => {
  const router = useIonRouter();
  const [vistorias, setVistorias] = useState<Vistoria[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [erro, setErro] = useState<string>();

  const carregar = useCallback(async () => {
    setIsLoading(true);
    setErro(undefined);
    try {
      setVistorias(await assinaturaService.listarPendentesDeHomologacao());
    } catch (e) {
      setErro(mensagemErroFilaHomologacao(e));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useIonViewWillEnter(() => {
    void carregar();
  }, [carregar]);

  const abrir = (v: Vistoria) => {
    router.push(`/visualizacao-vistoria/${v.id}?origem=homologacoes`, 'forward', 'push');
  };

  return (
    <IonPage className="homologacoes-page">
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={() => router.push('/home', 'root', 'replace')} aria-label="Voltar">
              <IonIcon slot="icon-only" icon={chevronBackOutline} />
            </IonButton>
          </IonButtons>
          <IonTitle>Homologações</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="homologacoes-content">
        <main className="homologacoes">
          <p className="homologacoes__texto">
            Vistorias assinadas pelos vistoriadores, aguardando a sua homologação. Abra cada uma, confira o
            documento e toque em “Homologar”.
          </p>

          {isLoading ? (
            <Loading label="Carregando vistorias..." size="md" color="orange" />
          ) : erro ? (
            <div className="homologacoes__falha">
              <p className="homologacoes__erro" role="alert">
                {erro}
              </p>
              <Button variant="outline" onClick={() => void carregar()}>
                Tentar de novo
              </Button>
            </div>
          ) : vistorias.length === 0 ? (
            <p className="homologacoes__vazia">Nenhuma vistoria aguardando homologação.</p>
          ) : (
            <div className="homologacoes__lista">
              {vistorias.map((v) => (
                <VistoriaCard key={v.id} vistoria={v} deOutroAgente onVerDetalhes={abrir} />
              ))}
            </div>
          )}
        </main>
      </IonContent>
    </IonPage>
  );
};

export default Homologacoes;
