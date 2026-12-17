import { ComponentType, ReactNode, useRef } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import { useParams } from 'react-router-dom';
import { Button, Loading, StepIndicator } from '@/components';
import { BackIcon, CloseIcon, NextIcon } from '@/components/icons/FormIcons';
import { FormularioVistoria as FormularioVistoriaEntity } from '@/domain/entities';
import { ErrosEtapa } from '@/domain/useCases';
import { useFormularioWizard } from '@/hooks/useFormularioWizard';
import EtapaIdentificacao from './etapas/Etapa1';
import EtapaCaracteristicasImovel from './etapas/Etapa2';
import EtapaPadraoConstrutivo from './etapas/Etapa3';
import EtapaEstrutura from './etapas/Etapa4';
import EtapaRevestimentos from './etapas/Etapa5';
import EtapaConservacao from './etapas/Etapa6';
import EtapaDestinos from './etapas/Etapa7';
import EtapaIntervencoes from './etapas/Etapa8';
import EtapaRemocao from './etapas/Etapa9';
import EtapaObservacao from './etapas/Etapa10';
import EtapaGrauRisco from './etapas/Etapa11';
import EtapaConclusao from './etapas/Etapa12';
import FormularioConcluido from './FormularioConcluido';
import './FormularioVistoria.css';

type EtapaRenderCtx = {
  dadosFormulario: FormularioVistoriaEntity;
  atualizarSecao: <K extends keyof FormularioVistoriaEntity>(
    secao: K
  ) => (novos: FormularioVistoriaEntity[K]) => void;
  erros: ErrosEtapa;
};

function criarRendererEtapa<K extends keyof FormularioVistoriaEntity>(
  secao: K,
  Componente: ComponentType<{
    dados: FormularioVistoriaEntity[K];
    onChange: (novos: FormularioVistoriaEntity[K]) => void;
    erros?: ErrosEtapa;
  }>,
  passarErros = false
) {
  return ({ dadosFormulario, atualizarSecao, erros }: EtapaRenderCtx) => (
    <Componente
      dados={dadosFormulario[secao]}
      onChange={atualizarSecao(secao)}
      {...(passarErros ? { erros } : {})}
    />
  );
}

const ETAPAS_RENDERERS: Record<number, (ctx: EtapaRenderCtx) => ReactNode> = {
  1: criarRendererEtapa('identificacao', EtapaIdentificacao, true),
  2: criarRendererEtapa('caracteristicasImovel', EtapaCaracteristicasImovel, true),
  3: criarRendererEtapa('padraoConstrutivo', EtapaPadraoConstrutivo, true),
  4: criarRendererEtapa('estrutura', EtapaEstrutura),
  5: criarRendererEtapa('revestimentos', EtapaRevestimentos),
  6: criarRendererEtapa('conservacao', EtapaConservacao),
  7: criarRendererEtapa('destinos', EtapaDestinos),
  8: criarRendererEtapa('intervencoes', EtapaIntervencoes),
  9: criarRendererEtapa('remocao', EtapaRemocao),
  10: criarRendererEtapa('observacao', EtapaObservacao),
  11: criarRendererEtapa('grauRisco', EtapaGrauRisco),
  12: criarRendererEtapa('conclusao', EtapaConclusao),
};

const FormularioVistoria = () => {
  const { id } = useParams<{ id: string }>();
  const contentRef = useRef<HTMLIonContentElement>(null);

  const {
    etapaAtual,
    totalEtapas,
    infoEtapaAtual,
    estaNaPrimeiraEtapa,
    estaNaUltimaEtapa,
    dadosFormulario,
    erros,
    isSalvando,
    isLoading,
    showConcluido,
    handleFechar,
    handleVoltar,
    handleProxima,
    atualizarSecao,
    handleVisualizarDocumento,
    handleVoltarHomeConcluido,
  } = useFormularioWizard(id, contentRef);

  const renderEtapa = () =>
    ETAPAS_RENDERERS[etapaAtual]?.({ dadosFormulario, atualizarSecao, erros }) ?? null;

  return (
    <IonPage className="formulario-page">
      <IonContent scrollY className="formulario-content" ref={contentRef} scrollEvents={true}>
        <div className="formulario-topo">
          <header className="formulario-header">
            <button
              type="button"
              className="formulario-header__btn-fechar"
              onClick={handleFechar}
              aria-label="Fechar formulário e voltar para Home"
              title="Fechar"
            >
              <CloseIcon />
            </button>
            <h1 className="formulario-header__titulo">Formulario</h1>
          </header>

          <StepIndicator
            etapaAtual={etapaAtual}
            totalEtapas={totalEtapas}
            tituloEtapa={infoEtapaAtual?.titulo}
            concluido={showConcluido}
          />
        </div>

        <section className="formulario-corpo">
          <div className="formulario-corpo__inner">
            {isLoading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                <Loading label="Carregando dados..." size="md" color="orange" />
              </div>
            ) : (
              renderEtapa()
            )}
          </div>
        </section>

        <footer className="formulario-rodape">
          <Button
            variant="secondary"
            size="lg"
            leftIcon={<BackIcon />}
            className="formulario-rodape__btn"
            onClick={handleVoltar}
            disabled={showConcluido}
          >
            {estaNaPrimeiraEtapa ? 'Fechar' : 'Voltar'}
          </Button>

          <Button
            variant="primary"
            size="lg"
            rightIcon={<NextIcon />}
            className="formulario-rodape__btn"
            onClick={handleProxima}
            loading={isSalvando}
            disabled={showConcluido}
          >
            {estaNaUltimaEtapa ? 'Concluir' : 'Próxima etapa'}
          </Button>
        </footer>

        {showConcluido && (
          <FormularioConcluido
            onVisualizarDocumento={handleVisualizarDocumento}
            onVoltarHome={handleVoltarHomeConcluido}
          />
        )}
      </IonContent>
    </IonPage>
  );
};

export default FormularioVistoria;