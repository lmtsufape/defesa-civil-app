export interface DadosIdentificacao {
  localidade: string;
  setor: string;
  titular: string;
  endereco: string;
  numero: string;
}

/**
 * Opção de um campo de escolha do formulário.
 * - `valor`: código enviado ao backend e guardado no estado (não muda).
 * - `rotulo`: texto exibido na tela (pode ser corrigido à vontade).
 */
export interface OpcaoFormulario {
  valor: string;
  rotulo: string;
}

export interface DadosCaracteristicasImovel {
  /** Códigos de `OPCOES_LOCALIZACAO`. */
  localizacao: string[];
  /** Códigos de `OPCOES_PRINCIPAIS_CAUSAS`. */
  principaisCausas: string[];
  imagemLocalizacao: string[];
  imagemPrincipaisCausas: string[];
}

export interface DadosPadraoConstrutivo {
  numeroPavimentos: string;
  areaAproximada: string;
  numeroComodos: string;
  numeroDormitorios: string;
  tempoConstrucao: string;
  /** Códigos de `OPCOES_PISO`. */
  piso: string[];
  outroPisoEspecificacao: string;
  /** Códigos de `OPCOES_SITUACAO_PISO`. */
  situacaoPiso: string[];
  imagemPiso: string[];
  imagemSituacaoPiso: string[];
}

export interface DadosEstrutura {
  estrutura: string[];
  outraEstruturaEspecificacao: string;
  vedacao: string[];
  outraVedacaoEspecificacao: string;
  situacaoParede: string[];
  imagemEstrutura: string[];
  imagemVedacao: string[];
  imagemSituacaoParede: string[];
}

export interface DadosRevestimentos {
  revestimentoExterno: string[];
  outroRevestimentoExternoEspecificacao: string;
  percentualRevestimentoExterno: string;
  percentualRevestimentoInterno: string;
  revestimentoInterno: string[];
  outroRevestimentoInternoEspecificacao: string;
  cobertura: string[];
  outraCoberturaEspecificacao: string;
  imagemRevestimentoExterno: string[];
  imagemRevestimentoInterno: string[];
  imagemCobertura: string[];
}

export interface DadosConservacao {
  conservacaoCobertura: string[];
  conservacaoEdificacao: string[];
  instalacaoEletrica: string[];
  sanitario: string[];
  outroSanitarioEspecificacao: string;
  imagemConservacaoCobertura: string[];
  imagemConservacaoEdificacao: string[];
  imagemInstalacaoEletrica: string[];
  imagemSanitario: string[];
}

export interface DadosDestinos {
  destinoEsgoto: string[];
  outroDestinoEsgotoEspecificacao: string;
  destinoAguasServidas: string[];
  outroDestinoAguasServidasEspecificacao: string;
  destinoLixo: string[];
  outroDestinoLixoEspecificacao: string;
  imagemDestinoEsgoto: string[];
  imagemDestinoAguasServidas: string[];
  imagemDestinoLixo: string[];
}

export interface DadosIntervencoes {
  parede: string[];
  coberta: string[];
  indicacaoAtuacao: string[];
  indicacaoDemolicao: string[];
  piso: string[];
  imagemParede: string[];
  imagemCoberta: string[];
  imagemIndicacaoAtuacao: string[];
  imagemIndicacaoDemolicao: string[];
  imagemPiso: string[];
}

export interface DadosObservacao {
  observacoes: string;
}

export interface DadosRemocao {
  motivoRemocao: string[];
  outroMotivoRemocaoEspecificacao: string;
  encaminhamentos: string[];
  imagemMotivoRemocao: string[];
  imagemEncaminhamentos: string[];
}

export interface DadosGrauRisco {
  grauRisco: string;
}

export interface DadosConclusao {
  analistaTecnico: string;
  chefiaGerente: string;
  data: string;
}

export interface FormularioVistoria {
  identificacao: DadosIdentificacao;
  caracteristicasImovel: DadosCaracteristicasImovel;
  padraoConstrutivo: DadosPadraoConstrutivo;
  estrutura: DadosEstrutura;
  revestimentos: DadosRevestimentos;
  conservacao: DadosConservacao;
  destinos: DadosDestinos;
  intervencoes: DadosIntervencoes;
  observacao: DadosObservacao;
  remocao: DadosRemocao;
  grauRisco: DadosGrauRisco;
  conclusao: DadosConclusao;
}

export interface EtapaFormulario {
  indice: number;
  titulo: string;
  subtitulo: string;
}