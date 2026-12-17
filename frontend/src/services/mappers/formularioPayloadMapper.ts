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
  const adicionarImagem = (campo: string, valor?: string[] | string) => {
    const lista = (Array.isArray(valor) ? valor : valor ? [valor] : [])
      .map((item) => item.trim())
      .filter(Boolean);
    if (lista.length > 0) {
      payload[campo] = lista;
    }
  };

  adicionarImagem('imagemLocalizacao', caracteristicasImovel?.imagemLocalizacao);
  adicionarImagem('imagemPrincipaisCausas', caracteristicasImovel?.imagemPrincipaisCausas);
  adicionarImagem('imagemPiso', padraoConstrutivo?.imagemPiso);
  adicionarImagem('imagemSituacaoPiso', padraoConstrutivo?.imagemSituacaoPiso);
  adicionarImagem('imagemEstrutura', estrutura?.imagemEstrutura);
  adicionarImagem('imagemVedacao', estrutura?.imagemVedacao);
  adicionarImagem('imagemSituacaoParede', estrutura?.imagemSituacaoParede);
  adicionarImagem('imagemRevestimentoExterno', revestimentos?.imagemRevestimentoExterno);
  adicionarImagem('imagemRevestimentoInterno', revestimentos?.imagemRevestimentoInterno);
  adicionarImagem('imagemCobertura', revestimentos?.imagemCobertura);
  adicionarImagem('imagemConservacaoCobertura', conservacao?.imagemConservacaoCobertura);
  adicionarImagem('imagemConservacaoEdificacao', conservacao?.imagemConservacaoEdificacao);
  adicionarImagem('imagemInstalacaoEletrica', conservacao?.imagemInstalacaoEletrica);
  adicionarImagem('imagemSanitario', conservacao?.imagemSanitario);
  adicionarImagem('imagemDestinoEsgoto', destinos?.imagemDestinoEsgoto);
  adicionarImagem('imagemDestinoAguasServidas', destinos?.imagemDestinoAguasServidas);
  adicionarImagem('imagemDestinoLixo', destinos?.imagemDestinoLixo);
  adicionarImagem('imagemParede', intervencoes?.imagemParede);
  adicionarImagem('imagemCoberta', intervencoes?.imagemCoberta);
  adicionarImagem('imagemIndicacaoAtuacao', intervencoes?.imagemIndicacaoAtuacao);
  adicionarImagem('imagemIndicacaoDemolicao', intervencoes?.imagemIndicacaoDemolicao);
  adicionarImagem('imagemPisoIntervencao', intervencoes?.imagemPiso);
  adicionarImagem('imagemMotivoRemocao', remocao?.imagemMotivoRemocao);
  adicionarImagem('imagemEncaminhamentos', remocao?.imagemEncaminhamentos);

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