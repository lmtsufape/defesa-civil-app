import { useState } from 'react';
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import {
  Button,
  ConfirmModal,
  FilterTabs,
  Loading,
  LogoutIcon,
  PlusIcon,
  RascunhoCard,
  SearchBar,
  StatsBadge,
  SyncIcon,
  UserHeader,
  VistoriaCard,
} from '@/components';
import { useAuthStore } from '@/store/useAuthStore';
import { ehAdministrador, ETAPAS_FORMULARIO, Vistoria } from '@/domain/entities';
import { useVistoriasHome } from '@/hooks';
import { Rascunho } from '@/services';
import './Home.css';

const Home = () => {
  const router = useIonRouter();
  const { usuario, logout, isLoading: isLoggingOut } = useAuthStore();
  // O administrador vê as vistorias de todos os agentes (o servidor manda todas).
  const admin = ehAdministrador(usuario);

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
    rascunhos,
    descartarRascunho,
  } = useVistoriasHome(usuario?.id, { deTodosOsAgentes: admin });
  const [modalLogoutAberto, setModalLogoutAberto] = useState(false);
  const [rascunhoParaDescartar, setRascunhoParaDescartar] = useState<Rascunho | null>(null);

  // Vistorias na fila ou em rascunho só voltam a ser enviadas/continuadas
  // quando ESTE agente entrar de novo neste aparelho.
  const naoEnviadas = contagem.pendentes + rascunhos.length;
  const avisoNaoEnviadas =
    naoEnviadas === 0
      ? ''
      : naoEnviadas === 1
        ? ' Atenção: há 1 vistoria não enviada neste aparelho. Ela fica guardada e continua quando você entrar de novo.'
        : ` Atenção: há ${naoEnviadas} vistorias não enviadas neste aparelho. Elas ficam guardadas e continuam quando você entrar de novo.`;
  const mensagemLogout =
    'Você será redirecionado para a tela de login e precisará informar suas credenciais novamente para acessar o sistema.' +
    avisoNaoEnviadas;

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

  const handleContinuarRascunho = (r: Rascunho) => {
    const rota = r.vistoriaId ? `/formulario-vistoria/${r.vistoriaId}` : '/formulario-vistoria';
    router.push(rota, 'forward', 'push');
  };

  const handleConfirmarDescarte = async () => {
    if (!rascunhoParaDescartar) return;
    await descartarRascunho(rascunhoParaDescartar.vistoriaId);
    setRascunhoParaDescartar(null);
  };

  return (
    <IonPage className="home-page">
      <IonContent scrollY className="home-content">
        <section className="home-topo">
          <div className="home-topo__linha-superior">
            <UserHeader
              nome={usuario?.nome || 'Agente'}
              prefixo={admin ? 'Adm.' : undefined}
              onClick={() => router.push('/perfil', 'forward', 'push')}
              ariaLabel="Abrir meu perfil"
            />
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
              <h1 className="home-topo__titulo">{admin ? 'Todas as Vistorias' : 'Minhas Vistorias'}</h1>
              <p className="home-topo__sub">
                {admin
                  ? 'Acompanhe os atendimentos de todos os agentes e homologue os assinados'
                  : 'Acompanhe seus atendimentos e continue de onde parou'}
              </p>
            </div>

            <div className="home-topo__acoes">
              <Button
                variant="primary"
                size="md"
                leftIcon={<PlusIcon />}
                className="home-topo__btn-nova"
                onClick={handleNovaVistoria}
              >
                Nova Vistoria
              </Button>
              {admin && (
                <Button
                  variant="outline"
                  size="md"
                  className="home-topo__btn-homologacoes"
                  onClick={() => router.push('/homologacoes', 'forward', 'push')}
                >
                  Homologações
                </Button>
              )}
            </div>
          </div>

          <StatsBadge contagem={contagem} />
        </section>

        <section className="home-lista">
          {rascunhos.map((r) => (
            <RascunhoCard
              key={r.vistoriaId ?? 'novo'}
              titular={r.formulario.identificacao.titular}
              etapa={r.etapa}
              totalEtapas={ETAPAS_FORMULARIO.length}
              atualizadoEm={r.atualizadoEm}
              editando={r.vistoriaId !== null}
              onContinuar={() => handleContinuarRascunho(r)}
              onDescartar={() => setRascunhoParaDescartar(r)}
            />
          ))}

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
                  deOutroAgente={admin && !!v.agenteResponsavelId && v.agenteResponsavelId !== usuario?.id}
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
          message={mensagemLogout}
          confirmLabel="Sair"
          cancelLabel="Cancelar"
          confirmVariant="danger"
          onConfirm={handleLogout}
          onCancel={handleFecharModalLogout}
          isLoading={isLoggingOut}
        />

        <ConfirmModal
          isOpen={rascunhoParaDescartar !== null}
          title="Descartar vistoria não concluída?"
          message="Tudo o que foi preenchido e ainda não foi enviado será perdido."
          confirmLabel="Descartar"
          cancelLabel="Manter"
          confirmVariant="danger"
          onConfirm={handleConfirmarDescarte}
          onCancel={() => setRascunhoParaDescartar(null)}
        />
      </IonContent>
    </IonPage>
  );
};

export default Home;
