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
  useIonToast,
} from '@ionic/react';
import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import {
  chevronBackOutline,
} from 'ionicons/icons';
import {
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
  acoesDaVistoria,
  ehAdministrador,
} from '@/domain/entities';
import { agruparFotosEmPaginas, extrairFotosFormulario } from '@/domain/useCases';
import { getLabels } from '@/utils/formUtils';
import { dataIsoParaBr } from '@/utils/formatters';
import { usePdfExport, useVisualizacaoVistoria } from '@/hooks';
import { AssinaturaModal, DownloadIcon, EditIcon, ZoomInIcon, ZoomOutIcon } from '@/components';
import { mensagemErroAssinatura } from '@/services';
import { useAuthStore } from '@/store';
import {
  PdfHeader,
  PdfSection,
  PdfFieldRow,
  PdfFooter,
  PdfMarcaDagua,
  PdfPhoto,
  SituacaoBanner,
} from './components';
import { useEscalaA4, useLupa } from './useZoomDocumento';
import './VisualizacaoVistoria.css';

const VisualizacaoVistoria = () => {
  const router = useIonRouter();
  const { id } = useParams<{ id: string }>();
  const { search } = useLocation();
  const veioDaFilaDeHomologacao = new URLSearchParams(search).get('origem') === 'homologacoes';
  const { usuario } = useAuthStore();
  const { dados, situacao, isLoading, assinar, homologar } = useVisualizacaoVistoria(id, {
    cargo: usuario?.cargo,
    matricula: usuario?.matricula,
  });
  const [presentToast] = useIonToast();
  const [modoAssinatura, setModoAssinatura] = useState<'assinar' | 'homologar'>('assinar');
  const [assinaturaAberta, setAssinaturaAberta] = useState(false);
  const [assinando, setAssinando] = useState(false);
  const [erroAssinatura, setErroAssinatura] = useState<string>();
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
    if (veioDaFilaDeHomologacao) router.push('/homologacoes', 'back', 'replace');
    else router.push('/home', 'root', 'replace');
  };

  const status = situacao?.status ?? null;
  // Sem dono informado: vistoria da fila do aparelho, que é sempre de quem está logado.
  const ehDono = !situacao?.donoId || situacao.donoId === usuario?.id;
  // Até a assinatura, o dono pode corrigir; depois, só por retificação.
  const { podeCorrigir, podeAssinar, podeHomologar } = acoesDaVistoria(status, {
    ehDono,
    ehAdministrador: ehAdministrador(usuario),
  });
  const handleCorrigir = () => {
    router.push(`/formulario-vistoria/${id}`, 'forward', 'push');
  };

  const abrirAssinatura = (modo: 'assinar' | 'homologar') => {
    setModoAssinatura(modo);
    setErroAssinatura(undefined);
    setAssinaturaAberta(true);
  };
  const fecharAssinatura = () => {
    if (!assinando) setAssinaturaAberta(false);
  };
  const handleAssinar = async (senha: string) => {
    setAssinando(true);
    setErroAssinatura(undefined);
    try {
      if (modoAssinatura === 'homologar') await homologar(senha);
      else await assinar(senha);
      setAssinaturaAberta(false);
      presentToast({
        message: modoAssinatura === 'homologar' ? 'Vistoria homologada.' : 'Vistoria assinada e lacrada.',
        color: 'success',
        duration: 3000,
        position: 'top',
      });
    } catch (e) {
      setErroAssinatura(mensagemErroAssinatura(e));
    } finally {
      setAssinando(false);
    }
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

  const paginasFotos = agruparFotosEmPaginas(extrairFotosFormulario(dados));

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

        <SituacaoBanner situacao={situacao} ehDono={ehDono} podeHomologar={podeHomologar} />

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

                <PdfFooter
                  analistaTecnico={dados.conclusao.analistaTecnico}
                  chefiaGerente={dados.conclusao.chefiaGerente}
                  autenticidade={situacao?.autenticidade}
                />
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
          {podeAssinar && (
            <button className="btn-assinar" onClick={() => abrirAssinatura('assinar')}>
              Assinar
            </button>
          )}
          {podeHomologar && (
            <button className="btn-assinar" onClick={() => abrirAssinatura('homologar')}>
              Homologar
            </button>
          )}
          {podeCorrigir && (
            <button className="btn-corrigir" onClick={handleCorrigir}>
              Corrigir <EditIcon />
            </button>
          )}
          <button className="btn-baixar" onClick={handleDownload}>
            Baixar <DownloadIcon />
          </button>
        </div>

        <AssinaturaModal
          isOpen={assinaturaAberta}
          protocolo={situacao?.protocolo ?? ''}
          titular={dados.identificacao.titular}
          endereco={[
            [dados.identificacao.endereco, dados.identificacao.numero].filter(Boolean).join(', '),
            dados.identificacao.localidade,
          ]
            .filter(Boolean)
            .join('. ')}
          grauRisco={dados.grauRisco.grauRisco}
          isLoading={assinando}
          erro={erroAssinatura}
          modo={modoAssinatura}
          autorNome={situacao?.autorNome}
          onConfirmar={handleAssinar}
          onCancelar={fecharAssinatura}
        />
      </IonContent>
    </IonPage>
  );
};

export default VisualizacaoVistoria;