import {
  FormularioVistoria,
  FORMULARIO_INICIAL_VAZIO,
  StatusVistoria,
  Vistoria,
} from '@/domain/entities';
import { env } from '@/data';

export type FormularioBackendShape = {
  id?: number | string;
  user_id?: number | string | null;
  titular?: string;
  endereco?: string;
  numero?: string | null;
  localidade?: string;
  preenchido_em?: string | null;
  created_at?: string | null;
  fotos_urls?: Record<string, string | string[]>;
  [key: string]: unknown;
};

const textoDe = (valor: unknown): string => (typeof valor === 'string' ? valor.trim() : '');

const arrayDe = (valor: unknown): string[] => {
  if (Array.isArray(valor)) return valor.map(String);
  if (typeof valor === 'string') return [valor];
  return [];
};

/**
 * Converte um formulário do backend para a entidade do frontend.
 */
export const mapearBackendParaFormulario = (raw: unknown): FormularioVistoria => {
  if (!raw || typeof raw !== 'object') return FORMULARIO_INICIAL_VAZIO;
  const f = raw as FormularioBackendShape;
  const urls = f.fotos_urls || {};
  const fotosRaw = (f.fotos as Record<string, string | string[]>) || {};

  const normalizarValorImagem = (valor: unknown): string[] => {
    const lista = Array.isArray(valor) ? valor : typeof valor === 'string' ? [valor] : [];
    return lista
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  };

  const resolverCaminhos = (valor: unknown): string[] =>
    normalizarValorImagem(valor).map((item) => {
      if (item.startsWith('data:image/') || item.startsWith('http')) return item;
      return `${env.API_URL}/storage/${item}`;
    });

  /**
   * Pega a(s) URL(s) da foto (suporta string e string[]).
   * O caminho relativo de `fotos` vem primeiro: é montado com o `env.API_URL` que o app
   * realmente acessa. O `fotos_urls` usa o APP_URL do backend (ex.: http://localhost:8000),
   * que não abre no celular nem quando o host difere do configurado no frontend.
   */
  const img = (campo: string, fallback?: string): string[] => {
    const deFotosRaw = resolverCaminhos(fotosRaw[campo]);
    if (deFotosRaw.length > 0) return deFotosRaw;

    const noRoot = normalizarValorImagem(f[campo]).filter(
      (item) => item.startsWith('data:image/') || item.startsWith('http')
    );
    if (noRoot.length > 0) return noRoot;

    const deUrls = normalizarValorImagem(urls[campo]);
    if (deUrls.length > 0) return deUrls;

    if (fallback) {
      const deFallbackRaw = resolverCaminhos(fotosRaw[fallback]);
      if (deFallbackRaw.length > 0) return deFallbackRaw;

      const noRootFallback = normalizarValorImagem(f[fallback]).filter(
        (item) => item.startsWith('data:image/') || item.startsWith('http')
      );
      if (noRootFallback.length > 0) return noRootFallback;

      const deFallbackUrls = normalizarValorImagem(urls[fallback]);
      if (deFallbackUrls.length > 0) return deFallbackUrls;
    }

    return [];
  };

  return {
    identificacao: {
      localidade: textoDe(f.localidade),
      setor: textoDe(f.setor),
      titular: textoDe(f.titular),
      endereco: textoDe(f.endereco),
      numero: textoDe(f.numero),
    },
    caracteristicasImovel: {
      localizacao: arrayDe(f.localizacao),
      principaisCausas: arrayDe(f.causas_problemas),
      imagemLocalizacao: img('imagemLocalizacao'),
      imagemPrincipaisCausas: img('imagemPrincipaisCausas'),
    },
    padraoConstrutivo: {
      numeroPavimentos: String(f.num_pavimentos ?? ''),
      areaAproximada: String(f.area_aproximada ?? ''),
      numeroComodos: String(f.num_comodos ?? ''),
      numeroDormitorios: String(f.num_dormitorios ?? ''),
      tempoConstrucao: String(f.tempo_construcao_anos ?? ''),
      piso: arrayDe(f.piso),
      outroPisoEspecificacao: textoDe(f.piso_especificacao),
      situacaoPiso: arrayDe(f.situacao_piso),
      imagemPiso: img('imagemPiso'),
      imagemSituacaoPiso: img('imagemSituacaoPiso'),
    },
    estrutura: {
      estrutura: arrayDe(f.estrutura),
      outraEstruturaEspecificacao: textoDe(f.estrutura_especificacao),
      vedacao: arrayDe(f.vedacao),
      outraVedacaoEspecificacao: textoDe(f.vedacao_especificacao),
      situacaoParede: arrayDe(f.situacao_parede),
      imagemEstrutura: img('imagemEstrutura'),
      imagemVedacao: img('imagemVedacao'),
      imagemSituacaoParede: img('imagemSituacaoParede'),
    },
    revestimentos: {
      revestimentoExterno: arrayDe(f.revestimento_externo),
      outroRevestimentoExternoEspecificacao: textoDe(f.revestimento_externo_especificacao),
      percentualRevestimentoExterno: textoDe(f.percentual_revestimento_externo),
      percentualRevestimentoInterno: textoDe(f.percentual_revestimento_interno),
      revestimentoInterno: arrayDe(f.revestimento_interno),
      outroRevestimentoInternoEspecificacao: textoDe(f.revestimento_interno_especificacao),
      cobertura: arrayDe(f.cobertura),
      outraCoberturaEspecificacao: textoDe(f.cobertura_especificacao),
      imagemRevestimentoExterno: img('imagemRevestimentoExterno'),
      imagemRevestimentoInterno: img('imagemRevestimentoInterno'),
      imagemCobertura: img('imagemCobertura'),
    },
    conservacao: {
      conservacaoCobertura: arrayDe(f.conservacao_cobertura),
      conservacaoEdificacao: arrayDe(f.conservacao_edificacao),
      instalacaoEletrica: arrayDe(f.instalacao_eletrica),
      sanitario: arrayDe(f.sanitario),
      outroSanitarioEspecificacao: textoDe(f.sanitario_especificacao),
      imagemConservacaoCobertura: img('imagemConservacaoCobertura'),
      imagemConservacaoEdificacao: img('imagemConservacaoEdificacao'),
      imagemInstalacaoEletrica: img('imagemInstalacaoEletrica'),
      imagemSanitario: img('imagemSanitario'),
    },
    destinos: {
      destinoEsgoto: arrayDe(f.destino_esgoto_primario),
      outroDestinoEsgotoEspecificacao: textoDe(f.destino_esgoto_primario_especificacao),
      destinoAguasServidas: arrayDe(f.destino_aguas_servidas),
      outroDestinoAguasServidasEspecificacao: textoDe(f.destino_aguas_servidas_especificacao),
      destinoLixo: arrayDe(f.destino_lixo),
      outroDestinoLixoEspecificacao: textoDe(f.destino_lixo_especificacao),
      imagemDestinoEsgoto: img('imagemDestinoEsgoto'),
      imagemDestinoAguasServidas: img('imagemDestinoAguasServidas'),
      imagemDestinoLixo: img('imagemDestinoLixo'),
    },
    intervencoes: {
      parede: arrayDe(f.intervencao_parede),
      coberta: arrayDe(f.intervencao_coberta),
      indicacaoAtuacao: arrayDe(f.indicacao_atuacao),
      indicacaoDemolicao: arrayDe(f.indicacao_demolicao),
      piso: arrayDe(f.intervencao_piso),
      imagemParede: img('imagemParede'),
      imagemCoberta: img('imagemCoberta'),
      imagemIndicacaoAtuacao: img('imagemIndicacaoAtuacao'),
      imagemIndicacaoDemolicao: img('imagemIndicacaoDemolicao'),
      imagemPiso: img('imagemPisoIntervencao', 'imagemPiso'),
    },
    observacao: {
      observacoes: textoDe(f.observacoes),
    },
    remocao: {
      motivoRemocao: arrayDe(f.motivo_remocao),
      outroMotivoRemocaoEspecificacao: textoDe(f.motivo_remocao_especificacao),
      encaminhamentos: arrayDe(f.encaminhamentos),
      imagemMotivoRemocao: img('imagemMotivoRemocao'),
      imagemEncaminhamentos: img('imagemEncaminhamentos'),
    },
    grauRisco: {
      grauRisco: textoDe(f.grau_risco),
    },
    conclusao: {
      analistaTecnico: textoDe(f.analista_tecnico),
      chefiaGerente: textoDe(f.chefia_gerente),
      data: textoDe(f.data_conclusao).slice(0, 10),
    },
  };
};

/** "Rua das Flores, 123. Bairro São João" (mesmo formato dos cards da Home). */
const montarEndereco = (f: FormularioBackendShape): string => {
  const rua = [textoDe(f.endereco), textoDe(f.numero)].filter(Boolean).join(', ');
  return [rua, textoDe(f.localidade)].filter(Boolean).join('. ');
};

/**
 * Converte um formulário no formato do backend (resposta de
 * `GET /formularios` ou payload guardado na fila) para o card da Home.
 */
export const mapearFormularioParaVistoria = (
  raw: unknown,
  opcoes: { id: string; status: StatusVistoria; protocolo?: string }
): Vistoria | null => {
  if (!raw || typeof raw !== 'object') return null;
  const f = raw as FormularioBackendShape;
  const data = new Date(f.preenchido_em || f.created_at || Date.now());
  return {
    id: opcoes.id,
    nomeSolicitante: textoDe(f.titular) || 'Titular não informado',
    endereco: montarEndereco(f),
    protocolo: opcoes.protocolo ?? `${data.getFullYear()}/${opcoes.id}`,
    status: opcoes.status,
    dataCriacao: data,
    agenteResponsavelId: f.user_id != null ? String(f.user_id) : undefined,
  };
};