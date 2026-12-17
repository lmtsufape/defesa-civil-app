import {
  IonContent,
  IonPage,
  IonHeader,
  IonToolbar,
  IonButtons,
  IonButton,
  IonIcon,
  IonTitle,
  IonLoading,
  useIonRouter,
} from '@ionic/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  chevronBackOutline,
} from 'ionicons/icons';
import {
  ROTULOS_IMAGENS_FORMULARIO,
  OPCOES_LOCALIZACAO,
  OPCOES_PRINCIPAIS_CAUSAS,
  OPCOES_PISO,
  OPCOES_SITUACAO_PISO,
  OPCOES_ESTRUTURA,
  OPCOES_VEDACAO,
  OPCOES_SITUACAO_PAREDE,
  OPCOES_REVESTIMENTO,
  OPCOES_COBERTURA,
  OPCOES_ESTADO_CONSERVACAO,
  OPCOES_INSTALACAO_ELETRICA,
  OPCOES_SANITARIO,
  OPCOES_DESTINO_ESGOTO,
  OPCOES_DESTINO_AGUAS_SERVIDAS,
  OPCOES_DESTINO_LIXO,
  OPCOES_INTERVENCAO_PAREDE,
  OPCOES_INTERVENCAO_COBERTA,
  OPCOES_INDICACAO_INTERVENCAO,
  OPCOES_MOTIVO_REMOCAO,
  OPCOES_ENCAMINHAMENTOS,
} from '@/domain/entities';
import { getLabels } from '@/utils/formUtils';
import { dataIsoParaBr } from '@/utils/formatters';
import { usePdfExport, useVisualizacaoVistoria } from '@/hooks';
import { DownloadIcon, ZoomInIcon, ZoomOutIcon } from '@/components';
import { PdfHeader, PdfSection, PdfFieldRow, PdfFooter, PdfMarcaDagua, PdfPhoto } from './components';
import './VisualizacaoVistoria.css';

/** Largura de uma folha A4 (210mm) em pixels CSS. */
const LARGURA_A4_PX = (210 * 96) / 25.4;

/**
 * Escala para a folha A4 caber de ponta a ponta na largura da tela.
 * Em telas maiores que a folha, mantém o tamanho real (1).
 */
const useEscalaA4 = () => {
  const calcular = () => Math.min(1, window.innerWidth / LARGURA_A4_PX);
  const [escala, setEscala] = useState(calcular);

  useEffect(() => {
    const atualizar = () => setEscala(calcular());
    window.addEventListener('resize', atualizar);
    return () => window.removeEventListener('resize', atualizar);
  }, []);

  return escala;
};

/** Níveis da lupa, multiplicando o tamanho em que a folha cabe na tela. */
const NIVEIS_LUPA = [1, 1.5, 2, 2.5, 3, 4];

/**
 * Controla a lupa da pré-visualização. Ao mudar o nível, mantém no centro da
 * tela o mesmo trecho do documento que estava sendo analisado.
 */
const useLupa = () => {
  const [nivel, setNivel] = useState(0);
  const contentRef = useRef<HTMLIonContentElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const ancoraRef = useRef<{ x: number; y: number; scrollEl: HTMLElement | null } | null>(null);

  const mudarNivel = async (novo: number) => {
    if (novo < 0 || novo >= NIVEIS_LUPA.length) return;
    const viewport = viewportRef.current;
    const scrollEl = (await contentRef.current?.getScrollElement()) ?? null;
    ancoraRef.current = {
      x: viewport ? (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth : 0.5,
      y: scrollEl ? (scrollEl.scrollTop + scrollEl.clientHeight / 2) / scrollEl.scrollHeight : 0,
      scrollEl,
    };
    setNivel(novo);
  };

  useLayoutEffect(() => {
    const ancora = ancoraRef.current;
    const viewport = viewportRef.current;
    if (!ancora || !viewport) return;
    ancoraRef.current = null;
    viewport.scrollLeft = ancora.x * viewport.scrollWidth - viewport.clientWidth / 2;
    if (ancora.scrollEl) {
      ancora.scrollEl.scrollTop =
        ancora.y * ancora.scrollEl.scrollHeight - ancora.scrollEl.clientHeight / 2;
    }
  }, [nivel]);

  return {
    fator: NIVEIS_LUPA[nivel],
    contentRef,
    viewportRef,
    podeAumentar: nivel < NIVEIS_LUPA.length - 1,
    podeDiminuir: nivel > 0,
    aumentar: () => mudarNivel(nivel + 1),
    diminuir: () => mudarNivel(nivel - 1),
    resetar: () => mudarNivel(0),
  };
};

const VisualizacaoVistoria = () => {
  const router = useIonRouter();
  const { id } = useParams<{ id: string }>();
  const { dados, isLoading } = useVisualizacaoVistoria(id);
  const { exportToPdf } = usePdfExport();
  const escala = useEscalaA4();
  const lupa = useLupa();

  const handleDownload = () => {
    const nomeTitular = dados.identificacao.titular || 'vistoria';
    const dataAtual = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
    exportToPdf({
      fileName: `Vistoria_${nomeTitular}_${dataAtual}`,
      containerSelector: '.pdf-container'
    });
  };

  const handleFechar = () => {
    router.push('/home', 'root', 'replace');
  };

  if (isLoading) return <IonLoading isOpen={true} message="Carregando visualização..." />;

  if (!dados) {
    return (
      <IonPage>
        <IonContent>
          <div className="visualizacao-erro">
            <h2>Vistoria não encontrada</h2>
            <p>Não foi possível carregar os dados desta vistoria.</p>
            <button onClick={handleFechar}>Voltar para Home</button>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  // Coleta todas as imagens que possuem valor
  const fotos: { label: string; url: string }[] = [];
  
  const adicionarSeExiste = (labelKey: string, valor?: string[] | string) => {
    const lista = (Array.isArray(valor) ? valor : valor ? [valor] : [])
      .map((u) => u.trim())
      .filter(Boolean);
    const rotuloBase = ROTULOS_IMAGENS_FORMULARIO[labelKey] || labelKey;
    lista.forEach((url, idx) => {
      const label = lista.length > 1 ? `${rotuloBase} (${idx + 1})` : rotuloBase;
      fotos.push({ label, url });
    });
  };

  adicionarSeExiste('imagemLocalizacao', dados.caracteristicasImovel.imagemLocalizacao);
  adicionarSeExiste('imagemPrincipaisCausas', dados.caracteristicasImovel.imagemPrincipaisCausas);
  adicionarSeExiste('imagemPiso', dados.padraoConstrutivo.imagemPiso);
  adicionarSeExiste('imagemSituacaoPiso', dados.padraoConstrutivo.imagemSituacaoPiso);
  adicionarSeExiste('imagemEstrutura', dados.estrutura.imagemEstrutura);
  adicionarSeExiste('imagemVedacao', dados.estrutura.imagemVedacao);
  adicionarSeExiste('imagemSituacaoParede', dados.estrutura.imagemSituacaoParede);
  adicionarSeExiste('imagemRevestimentoExterno', dados.revestimentos.imagemRevestimentoExterno);
  adicionarSeExiste('imagemRevestimentoInterno', dados.revestimentos.imagemRevestimentoInterno);
  adicionarSeExiste('imagemCobertura', dados.revestimentos.imagemCobertura);
  adicionarSeExiste('imagemConservacaoCobertura', dados.conservacao.imagemConservacaoCobertura);
  adicionarSeExiste('imagemConservacaoEdificacao', dados.conservacao.imagemConservacaoEdificacao);
  adicionarSeExiste('imagemInstalacaoEletrica', dados.conservacao.imagemInstalacaoEletrica);
  adicionarSeExiste('imagemSanitario', dados.conservacao.imagemSanitario);
  adicionarSeExiste('imagemDestinoEsgoto', dados.destinos.imagemDestinoEsgoto);
  adicionarSeExiste('imagemDestinoAguasServidas', dados.destinos.imagemDestinoAguasServidas);
  adicionarSeExiste('imagemDestinoLixo', dados.destinos.imagemDestinoLixo);
  adicionarSeExiste('imagemParede', dados.intervencoes.imagemParede);
  adicionarSeExiste('imagemCoberta', dados.intervencoes.imagemCoberta);
  adicionarSeExiste('imagemIndicacaoAtuacao', dados.intervencoes.imagemIndicacaoAtuacao);
  adicionarSeExiste('imagemIndicacaoDemolicao', dados.intervencoes.imagemIndicacaoDemolicao);
  adicionarSeExiste('imagemPisoIntervencao', dados.intervencoes.imagemPiso);
  adicionarSeExiste('imagemMotivoRemocao', dados.remocao.imagemMotivoRemocao);
  adicionarSeExiste('imagemEncaminhamentos', dados.remocao.imagemEncaminhamentos);

  // Agrupa fotos em pares para as páginas do PDF (4 por página)
  const paginasFotos: { label: string; url: string }[][] = [];
  for (let i = 0; i < fotos.length; i += 4) {
    paginasFotos.push(fotos.slice(i, i + 4));
  }

  return (
    <IonPage className="visualizacao-page">
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={handleFechar}>
              <IonIcon slot="icon-only" icon={chevronBackOutline} color="medium" />
            </IonButton>
          </IonButtons>
          <IonTitle>Visualização da Vistoria</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="visualizacao-content" ref={lupa.contentRef}>
        <div slot="fixed" className="lupa-controles" role="group" aria-label="Zoom do documento">
          <button
            type="button"
            className="lupa-controles__btn"
            onClick={lupa.aumentar}
            disabled={!lupa.podeAumentar}
            aria-label="Aumentar zoom"
            title="Aumentar zoom"
          >
            <ZoomInIcon />
          </button>
          <button
            type="button"
            className="lupa-controles__nivel"
            onClick={lupa.resetar}
            disabled={!lupa.podeDiminuir}
            aria-label="Voltar ao tamanho da tela"
            title="Voltar ao tamanho da tela"
          >
            {Math.round(lupa.fator * 100)}%
          </button>
          <button
            type="button"
            className="lupa-controles__btn"
            onClick={lupa.diminuir}
            disabled={!lupa.podeDiminuir}
            aria-label="Diminuir zoom"
            title="Diminuir zoom"
          >
            <ZoomOutIcon />
          </button>
        </div>

        {/* Rolagem lateral quando a lupa deixa a folha maior que a tela */}
        <div className="pdf-viewport" ref={lupa.viewportRef}>
          {/* Mesmo layout do PDF exportado, reduzido para caber na largura da tela */}
          <div
            className={`pdf-escala force-desktop-layout ${escala < 1 ? 'pdf-escala--ajustada' : ''}`}
            style={{ zoom: escala * lupa.fator }}
          >
            <div className="pdf-container">
              {/* Página 1 */}
              <div className="pdf-page A4">
                <PdfMarcaDagua />
                <PdfHeader 
                  localidade={dados.identificacao.localidade}
                  setor={dados.identificacao.setor}
                  titular={dados.identificacao.titular}
                  endereco={dados.identificacao.endereco}
                  numero={dados.identificacao.numero}
                />

                <PdfSection title="CARACTERIZAÇÃO DO IMÓVEL:">
                  <PdfFieldRow 
                    label="LOCALIZAÇÃO" 
                    value={getLabels(dados.caracteristicasImovel.localizacao, OPCOES_LOCALIZACAO)} 
                    wrap 
                  />
                  <PdfFieldRow 
                    label="PRINCIPAIS CAUSAS DE PROBLEMAS" 
                    value={getLabels(dados.caracteristicasImovel.principaisCausas, OPCOES_PRINCIPAIS_CAUSAS)} 
                    wrap 
                  />
                </PdfSection>

                <PdfSection title="PADRÃO CONSTRUTIVO:">
                  <div className="pdf-grid-2">
                    <div className="pdf-column">
                      <PdfFieldRow label="Nº. DE PAVIMENTOS" value={dados.padraoConstrutivo.numeroPavimentos} />
                      <PdfFieldRow label="ÁREA APROXIMADA" value={dados.padraoConstrutivo.areaAproximada} unit="m²" />
                      <PdfFieldRow label="Nº. DE CÔMODOS" value={dados.padraoConstrutivo.numeroComodos} />
                      <PdfFieldRow label="Nº. DE DORMITÓRIOS" value={dados.padraoConstrutivo.numeroDormitorios} />
                      <PdfFieldRow label="TEMPO DE CONSTRUÇÃO" value={dados.padraoConstrutivo.tempoConstrucao} unit="anos" />
                    </div>
                    <div className="pdf-column">
                      <PdfFieldRow 
                        label="PISO" 
                        value={getLabels(dados.padraoConstrutivo.piso, OPCOES_PISO, dados.padraoConstrutivo.outroPisoEspecificacao)} 
                        wrap 
                      />
                      <PdfFieldRow 
                        label="SITUAÇÃO DO PISO" 
                        value={getLabels(dados.padraoConstrutivo.situacaoPiso, OPCOES_SITUACAO_PISO)} 
                        wrap 
                      />
                    </div>
                  </div>
                </PdfSection>

                <PdfSection title="ESTRUTURA E VEDAÇÃO:">
                  <PdfFieldRow 
                    label="ESTRUTURA" 
                    value={getLabels(dados.estrutura.estrutura, OPCOES_ESTRUTURA, dados.estrutura.outraEstruturaEspecificacao)} 
                    wrap 
                  />
                  <PdfFieldRow 
                    label="VEDAÇÃO" 
                    value={getLabels(dados.estrutura.vedacao, OPCOES_VEDACAO, dados.estrutura.outraVedacaoEspecificacao)} 
                    wrap 
                  />
                  <PdfFieldRow label="SITUAÇÃO DA PAREDE" value={getLabels(dados.estrutura.situacaoParede, OPCOES_SITUACAO_PAREDE)} wrap />
                </PdfSection>

                <PdfSection title="REVESTIMENTOS E COBERTURA:">
                  <div className="pdf-field-row pdf-field-row--wrap">
                    <span className="pdf-label">REVESTIMENTO EXTERNO:</span>
                    <span className="pdf-value">{getLabels(dados.revestimentos.revestimentoExterno, OPCOES_REVESTIMENTO, dados.revestimentos.outroRevestimentoExternoEspecificacao)}</span>
                    <span className="pdf-label" style={{ marginLeft: '10px' }}>PORCENTAGEM:</span>
                    <span className="pdf-value">{dados.revestimentos.percentualRevestimentoExterno}%</span>
                  </div>
                  <div className="pdf-field-row pdf-field-row--wrap">
                    <span className="pdf-label">REVESTIMENTO INTERNO:</span>
                    <span className="pdf-value">{getLabels(dados.revestimentos.revestimentoInterno, OPCOES_REVESTIMENTO, dados.revestimentos.outroRevestimentoInternoEspecificacao)}</span>
                    <span className="pdf-label" style={{ marginLeft: '10px' }}>PORCENTAGEM:</span>
                    <span className="pdf-value">{dados.revestimentos.percentualRevestimentoInterno}%</span>
                  </div>
                  <PdfFieldRow 
                    label="COBERTURA" 
                    value={getLabels(dados.revestimentos.cobertura, OPCOES_COBERTURA, dados.revestimentos.outraCoberturaEspecificacao)} 
                    wrap 
                  />
                </PdfSection>

                <PdfSection title="ESTADO DE CONSERVAÇÃO:">
                  <div className="pdf-grid-2">
                    <div className="pdf-column">
                      <PdfFieldRow label="DA COBERTA" value={getLabels(dados.conservacao.conservacaoCobertura, OPCOES_ESTADO_CONSERVACAO)} wrap />
                      <PdfFieldRow label="DA EDIFICAÇÃO" value={getLabels(dados.conservacao.conservacaoEdificacao, OPCOES_ESTADO_CONSERVACAO)} wrap />
                    </div>
                    <div className="pdf-column">
                      <PdfFieldRow label="INSTALAÇÕES ELÉTRICAS" value={getLabels(dados.conservacao.instalacaoEletrica, OPCOES_INSTALACAO_ELETRICA)} wrap />
                      <PdfFieldRow 
                        label="SANITÁRIO" 
                        value={getLabels(dados.conservacao.sanitario, OPCOES_SANITARIO, dados.conservacao.outroSanitarioEspecificacao)} 
                        wrap 
                      />
                    </div>
                  </div>
                </PdfSection>

                <PdfSection title="DESTINOS:">
                  <PdfFieldRow label="ESGOTO PRIMÁRIO" value={getLabels(dados.destinos.destinoEsgoto, OPCOES_DESTINO_ESGOTO, dados.destinos.outroDestinoEsgotoEspecificacao)} wrap />
                  <PdfFieldRow label="ÁGUAS SERVIDAS" value={getLabels(dados.destinos.destinoAguasServidas, OPCOES_DESTINO_AGUAS_SERVIDAS, dados.destinos.outroDestinoAguasServidasEspecificacao)} wrap />
                  <PdfFieldRow label="LIXO" value={getLabels(dados.destinos.destinoLixo, OPCOES_DESTINO_LIXO, dados.destinos.outroDestinoLixoEspecificacao)} wrap />
                </PdfSection>

                <PdfSection title="INTERVENÇÕES E ATUAÇÃO:">
                  <PdfFieldRow label="PAREDE" value={getLabels(dados.intervencoes.parede, OPCOES_INTERVENCAO_PAREDE)} wrap />
                  <PdfFieldRow label="COBERTA" value={getLabels(dados.intervencoes.coberta, OPCOES_INTERVENCAO_COBERTA)} wrap />
                  <PdfFieldRow label="INDICAÇÃO DE ATUAÇÃO" value={getLabels(dados.intervencoes.indicacaoAtuacao, OPCOES_INDICACAO_INTERVENCAO)} wrap />
                  <PdfFieldRow label="INDICAÇÃO DE DEMOLIÇÃO" value={getLabels(dados.intervencoes.indicacaoDemolicao, OPCOES_INDICACAO_INTERVENCAO)} wrap />
                </PdfSection>
              </div>

              {/* Página 2 (Agora Página Final) */}
              <div className="pdf-page A4">
                <PdfMarcaDagua />
                <PdfHeader 
                  localidade={dados.identificacao.localidade}
                  setor={dados.identificacao.setor}
                  titular={dados.identificacao.titular}
                  endereco={dados.identificacao.endereco}
                  numero={dados.identificacao.numero}
                />

                <PdfSection title="REMOÇÃO E ENCAMINHAMENTOS:">
                  <PdfFieldRow label="MOTIVO DA REMOÇÃO" value={getLabels(dados.remocao.motivoRemocao, OPCOES_MOTIVO_REMOCAO, dados.remocao.outroMotivoRemocaoEspecificacao)} wrap />
                  <PdfFieldRow label="ENCAMINHAMENTOS" value={getLabels(dados.remocao.encaminhamentos, OPCOES_ENCAMINHAMENTOS)} wrap />
                </PdfSection>
                
                <PdfSection title="OBSERVAÇÕES:">
                  <div className="pdf-value pdf-value--box" style={{ minHeight: '200px', padding: '10px', border: '1px solid #000', marginTop: '10px', lineHeight: '1.5' }}>
                    {dados.observacao.observacoes || 'Nenhuma observação registrada.'}
                  </div>
                </PdfSection>

                <PdfSection title="CONCLUSÃO E GRAU DE RISCO:" style={{ marginTop: '20px' }}>
                  <div className="pdf-grid-2">
                    <PdfFieldRow label="GRAU DE RISCO" value={dados.grauRisco.grauRisco || 'Não definido'} style={{ fontSize: '12pt', fontWeight: 'bold' }} />
                    <PdfFieldRow label="DATA DA VISTORIA" value={dataIsoParaBr(dados.conclusao.data)} />
                  </div>
                </PdfSection>

                <PdfFooter analistaTecnico={dados.conclusao.analistaTecnico} chefiaGerente={dados.conclusao.chefiaGerente} />
              </div>

              {/* Páginas de Registros Fotográficos (2 por página) - Agora no FINAL */}
              {paginasFotos.map((par, index) => (
                <div key={`page-photo-${index}`} className="pdf-page A4">
                  <PdfMarcaDagua />
                  <PdfHeader 
                    localidade={dados.identificacao.localidade}
                    setor={dados.identificacao.setor}
                    titular={dados.identificacao.titular}
                    endereco={dados.identificacao.endereco}
                    numero={dados.identificacao.numero}
                  />
                  
                  <PdfSection title={`REGISTROS FOTOGRÁFICOS - PARTE ${index + 1}`}>
                    <div className="pdf-photos-grid">
                      {par.map((foto, fIdx) => (
                        <PdfPhoto key={`foto-${index}-${fIdx}`} url={foto.url} label={foto.label} />
                      ))}
                    </div>
                  </PdfSection>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="visualizacao-footer">
          <button className="btn-baixar" onClick={handleDownload}>
            Baixar <DownloadIcon />
          </button>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default VisualizacaoVistoria;