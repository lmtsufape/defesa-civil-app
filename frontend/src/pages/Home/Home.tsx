import { useState } from 'react';
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import {
  Button,
  ConfirmModal,
  FilterTabs,
  Loading,
  LogoutIcon,
  PlusIcon,
  SearchBar,
  StatsBadge,
  SyncIcon,
  UserHeader,
  VistoriaCard,
} from '@/components';
import { useAuthStore } from '@/store/useAuthStore';
import { Vistoria } from '@/domain/entities';
import { useVistoriasHome } from '@/hooks';
import './Home.css';

const Home = () => {
  const router = useIonRouter();
  const { usuario, logout, isLoading: isLoggingOut } = useAuthStore();

  const {
    vistoriasFiltradas,
    contagem,
    isLoading,
    busca,
    setBusca,
    filtro,
    setFiltro,
    atualizar,
    isAtualizando,
  } = useVistoriasHome(usuario?.id);
  const [modalLogoutAberto, setModalLogoutAberto] = useState(false);

  const handleLogout = async () => {
    setModalLogoutAberto(false);
    await logout();
    router.push('/login', 'root', 'replace');
  };

  const handleAbrirModalLogout = () => setModalLogoutAberto(true);
  const handleFecharModalLogout = () => setModalLogoutAberto(false);

  const handleNovaVistoria = () => {
    router.push('/formulario-vistoria', 'forward', 'push');
  };

  // Navega para a tela de continuação/edição da vistoria selecionada.
  const handleContinuar = (v: Vistoria) => {
    router.push(`/formulario-vistoria/${v.id}`, 'forward', 'push');
  };

  const handleVerDetalhes = (v: Vistoria) => {
    router.push(`/visualizacao-vistoria/${v.id}`, 'forward', 'push');
  };

  return (
    <IonPage className="home-page">
      <IonContent scrollY className="home-content">
        <section className="home-topo">
          <div className="home-topo__linha-superior">
            <UserHeader nome={usuario?.nome || 'Agente'} />
            <button
              type="button"
              className="home-topo__btn-logout"
              onClick={handleAbrirModalLogout}
              aria-label="Sair"
              title="Sair"
            >
              <LogoutIcon />
            </button>
          </div>

          <div className="home-topo__corpo">
            <div className="home-topo__info">
              <h1 className="home-topo__titulo">Minhas Vistorias</h1>
              <p className="home-topo__sub">
                Acompanhe seus atendimentos e continue de onde parou
              </p>
            </div>

            <Button
              variant="primary"
              size="md"
              leftIcon={<PlusIcon />}
              className="home-topo__btn-nova"
              onClick={handleNovaVistoria}
            >
              Nova Vistoria
            </Button>
          </div>

          <StatsBadge contagem={contagem} />
        </section>

        <section className="home-lista">
          <SearchBar
            value={busca}
            onChange={setBusca}
            placeholder="Buscar por nome ou protocolo"
          />

          <div className="home-lista__filtros">
            <FilterTabs filtroAtivo={filtro} onChange={setFiltro} />
            <button
              type="button"
              className={`home-lista__btn-sync ${isAtualizando ? 'home-lista__btn-sync--girando' : ''}`}
              onClick={atualizar}
              disabled={isAtualizando || isLoading}
              aria-label="Atualizar lista"
              title="Atualizar lista"
            >
              <SyncIcon />
            </button>
          </div>

          {isLoading ? (
            <div className="home-lista__loading">
              <Loading label="Carregando vistorias..." size="md" color="orange" />
            </div>
          ) : vistoriasFiltradas.length === 0 ? (
            <div className="home-lista__vazia">
              <p className="home-lista__vazia-msg">
                Nenhuma vistoria encontrada para os filtros selecionados.
              </p>
            </div>
          ) : (
            <div className="home-lista__cards">
              {vistoriasFiltradas.map((v) => (
                <VistoriaCard
                  key={v.id}
                  vistoria={v}
                  onContinuar={handleContinuar}
                  onVerDetalhes={handleVerDetalhes}
                />
              ))}
            </div>
          )}
        </section>

        {(isLoading || isLoggingOut) && (
          <Loading
            variant="overlay"
            label={isLoggingOut ? 'Saindo...' : 'Carregando...'}
            size="md"
            color="orange"
          />
        )}

        <ConfirmModal
          isOpen={modalLogoutAberto}
          title="Deseja realmente sair?"
          message="Você será redirecionado para a tela de login e precisará informar suas credenciais novamente para acessar o sistema."
          confirmLabel="Sair"
          cancelLabel="Cancelar"
          confirmVariant="danger"
          onConfirm={handleLogout}
          onCancel={handleFecharModalLogout}
          isLoading={isLoggingOut}
        />
      </IonContent>
    </IonPage>
  );
};

export default Home;
