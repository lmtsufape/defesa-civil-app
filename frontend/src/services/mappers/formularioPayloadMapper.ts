import {
  FormularioVistoria,
  OPCAO_PISO_OUTRO,
} from '@/domain/entities';

const paraInteiro = (valor: string): number | null => {
  const limpo = valor.trim();
  return limpo ? parseInt(limpo, 10) : null;
};

const paraDecimal = (valor: string): number | null => {
  const limpo = valor.trim().replace(',', '.');
  return limpo ? Number(limpo) : null;
};

const textoOuNull = (valor: string): string | null => valor.trim() || null;

const arrayOuVazio = (val: unknown): string[] => {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) return [val.trim()];
  return [];
};

/** Campos de foto do backend e onde cada um fica no formulário. */
const CAMPOS_FOTO: ReadonlyArray<[string, (f: FormularioVistoria) => string[] | string | undefined]> = [
  ['imagemLocalizacao', (f) => f.caracteristicasImovel?.imagemLocalizacao],
  ['imagemPrincipaisCausas', (f) => f.caracteristicasImovel?.imagemPrincipaisCausas],
  ['imagemPiso', (f) => f.padraoConstrutivo?.imagemPiso],
  ['imagemSituacaoPiso', (f) => f.padraoConstrutivo?.imagemSituacaoPiso],
  ['imagemEstrutura', (f) => f.estrutura?.imagemEstrutura],
  ['imagemVedacao', (f) => f.estrutura?.imagemVedacao],
  ['imagemSituacaoParede', (f) => f.estrutura?.imagemSituacaoParede],
  ['imagemRevestimentoExterno', (f) => f.revestimentos?.imagemRevestimentoExterno],
  ['imagemRevestimentoInterno', (f) => f.revestimentos?.imagemRevestimentoInterno],
  ['imagemCobertura', (f) => f.revestimentos?.imagemCobertura],
  ['imagemConservacaoCobertura', (f) => f.conservacao?.imagemConservacaoCobertura],
  ['imagemConservacaoEdificacao', (f) => f.conservacao?.imagemConservacaoEdificacao],
  ['imagemInstalacaoEletrica', (f) => f.conservacao?.imagemInstalacaoEletrica],
  ['imagemSanitario', (f) => f.conservacao?.imagemSanitario],
  ['imagemDestinoEsgoto', (f) => f.destinos?.imagemDestinoEsgoto],
  ['imagemDestinoAguasServidas', (f) => f.destinos?.imagemDestinoAguasServidas],
  ['imagemDestinoLixo', (f) => f.destinos?.imagemDestinoLixo],
  ['imagemParede', (f) => f.intervencoes?.imagemParede],
  ['imagemCoberta', (f) => f.intervencoes?.imagemCoberta],
  ['imagemIndicacaoAtuacao', (f) => f.intervencoes?.imagemIndicacaoAtuacao],
  ['imagemIndicacaoDemolicao', (f) => f.intervencoes?.imagemIndicacaoDemolicao],
  ['imagemPisoIntervencao', (f) => f.intervencoes?.imagemPiso],
  ['imagemMotivoRemocao', (f) => f.remocao?.imagemMotivoRemocao],
  ['imagemEncaminhamentos', (f) => f.remocao?.imagemEncaminhamentos],
];

/**
 * Todos os campos de foto. Um campo sem fotos não vai no payload; numa
 * correção, o envio usa esta lista para limpar no servidor o campo esvaziado.
 */
export const CAMPOS_FOTO_BACKEND: readonly string[] = CAMPOS_FOTO.map(([campo]) => campo);

/**
 * Monta o JSON esperado por `POST /api/formularios`.
 * Os campos de escolha já estão guardados como códigos do backend
 * (ver `OpcaoFormulario.valor`), então vão direto.
 */
export const mapearFormularioParaBackend = (
  formulario: FormularioVistoria
): Record<string, unknown> => {
  const {
    identificacao,
    caracteristicasImovel,
    padraoConstrutivo,
    estrutura,
    revestimentos,
    conservacao,
    destinos,
    intervencoes,
    observacao,
    remocao,
    grauRisco,
    conclusao,
  } = formulario;

  const localizacao = arrayOuVazio(caracteristicasImovel?.localizacao);
  const piso = arrayOuVazio(padraoConstrutivo?.piso);
  const situacaoPiso = arrayOuVazio(padraoConstrutivo?.situacaoPiso);

  const temOutroPiso = piso.some(
    (p) =>
      p === OPCAO_PISO_OUTRO ||
      p.toLowerCase() === 'outro' ||
      p.toLowerCase() === 'outro (espec)'
  );

  const payload: Record<string, unknown> = {
    localidade: identificacao.localidade.trim(),
    setor: textoOuNull(identificacao.setor),
    titular: identificacao.titular.trim(),
    endereco: identificacao.endereco.trim(),
    numero: textoOuNull(identificacao.numero),

    localizacao,
    causas_problemas: caracteristicasImovel?.principaisCausas ?? [],

    num_pavimentos: paraInteiro(padraoConstrutivo?.numeroPavimentos ?? ''),
    area_aproximada: paraDecimal(padraoConstrutivo?.areaAproximada ?? ''),
    num_comodos: paraInteiro(padraoConstrutivo?.numeroComodos ?? ''),
    num_dormitorios: paraInteiro(padraoConstrutivo?.numeroDormitorios ?? ''),
    tempo_construcao_anos: paraInteiro(padraoConstrutivo?.tempoConstrucao ?? ''),
    piso,
    piso_especificacao: temOutroPiso
      ? textoOuNull(padraoConstrutivo?.outroPisoEspecificacao ?? '')
      : null,
    situacao_piso: situacaoPiso,

    preenchido_em: new Date().toISOString(),
  };

  if (estrutura) {
    payload.estrutura = estrutura.estrutura;
    payload.estrutura_especificacao = textoOuNull(estrutura.outraEstruturaEspecificacao);
    payload.vedacao = estrutura.vedacao;
    payload.vedacao_especificacao = textoOuNull(estrutura.outraVedacaoEspecificacao);
    payload.situacao_parede = estrutura.situacaoParede;
  }

  if (revestimentos) {
    payload.revestimento_externo = revestimentos.revestimentoExterno;
    payload.revestimento_externo_especificacao = textoOuNull(revestimentos.outroRevestimentoExternoEspecificacao);
    payload.percentual_revestimento_externo = textoOuNull(revestimentos.percentualRevestimentoExterno);
    payload.percentual_revestimento_interno = textoOuNull(revestimentos.percentualRevestimentoInterno);
    payload.revestimento_interno = revestimentos.revestimentoInterno;
    payload.revestimento_interno_especificacao = textoOuNull(revestimentos.outroRevestimentoInternoEspecificacao);
    payload.cobertura = revestimentos.cobertura;
    payload.cobertura_especificacao = textoOuNull(revestimentos.outraCoberturaEspecificacao);
  }

  if (conservacao) {
    payload.conservacao_cobertura = conservacao.conservacaoCobertura;
    payload.conservacao_edificacao = conservacao.conservacaoEdificacao;
    payload.instalacao_eletrica = conservacao.instalacaoEletrica;
    payload.sanitario = conservacao.sanitario;
    payload.sanitario_especificacao = textoOuNull(conservacao.outroSanitarioEspecificacao);
  }

  if (destinos) {
    payload.destino_esgoto_primario = destinos.destinoEsgoto;
    payload.destino_esgoto_primario_especificacao = textoOuNull(destinos.outroDestinoEsgotoEspecificacao);
    payload.destino_aguas_servidas = destinos.destinoAguasServidas;
    payload.destino_aguas_servidas_especificacao = textoOuNull(destinos.outroDestinoAguasServidasEspecificacao);
    payload.destino_lixo = destinos.destinoLixo;
    payload.destino_lixo_especificacao = textoOuNull(destinos.outroDestinoLixoEspecificacao);
  }

  if (intervencoes) {
    payload.intervencao_parede = intervencoes.parede;
    payload.intervencao_coberta = intervencoes.coberta;
    payload.indicacao_atuacao = intervencoes.indicacaoAtuacao;
    payload.indicacao_demolicao =
      intervencoes.indicacaoDemolicao && intervencoes.indicacaoDemolicao.length > 0
        ? intervencoes.indicacaoDemolicao
        : null;
    payload.intervencao_piso = intervencoes.piso;
  }

  // Imagens (sempre enviadas como array para suportar múltiplas fotos por campo)
  for (const [campo, ler] of CAMPOS_FOTO) {
    const valor = ler(formulario);
    const lista = (Array.isArray(valor) ? valor : valor ? [valor] : [])
      .map((item) => item.trim())
      .filter(Boolean);
    if (lista.length > 0) {
      payload[campo] = lista;
    }
  }

  if (observacao) {
    payload.observacoes = textoOuNull(observacao.observacoes);
  }

  if (remocao) {
    payload.motivo_remocao =
      remocao.motivoRemocao && remocao.motivoRemocao.length > 0
        ? remocao.motivoRemocao
        : null;
    payload.motivo_remocao_especificacao = textoOuNull(remocao.outroMotivoRemocaoEspecificacao);
    payload.encaminhamentos = remocao.encaminhamentos;
  }

  if (grauRisco) {
    payload.grau_risco = textoOuNull(grauRisco.grauRisco);
  }

  if (conclusao) {
    payload.analista_tecnico = textoOuNull(conclusao.analistaTecnico);
    payload.chefia_gerente = textoOuNull(conclusao.chefiaGerente);
    payload.data_conclusao = textoOuNull(conclusao.data);
  }

  return payload;
};