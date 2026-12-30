<?php

namespace App\Services;

use App\Models\Assinatura;
use App\Models\Formulario;
use Carbon\CarbonInterface;

class AutenticidadeService
{
    private const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

    public function gerarCodigoVerificador(): string
    {
        $ano = now()->format('Y');

        do {
            $codigo = sprintf(
                'DC-%s-%s-%s',
                $ano,
                $this->gerarBloco(4),
                $this->gerarBloco(4)
            );
        } while (Formulario::where('codigo_verificador', $codigo)->exists());

        return $codigo;
    }

    public function calcularHashDocumento(Formulario $formulario): string
    {
        $snapshot = [
            'id' => (int) $formulario->id,
            'user_id' => (int) $formulario->user_id,
            'formulario_origem_id' => $formulario->formulario_origem_id ? (int) $formulario->formulario_origem_id : null,
            'localidade' => $this->normalizarTexto($formulario->localidade),
            'setor' => $this->normalizarTexto($formulario->setor),
            'titular' => $this->normalizarTexto($formulario->titular),
            'endereco' => $this->normalizarTexto($formulario->endereco),
            'numero' => $this->normalizarTexto($formulario->numero),
            'localizacao' => $this->normalizarValor($formulario->localizacao),
            'causas_problemas' => $this->normalizarValor($formulario->causas_problemas),
            'num_pavimentos' => $formulario->num_pavimentos !== null ? (int) $formulario->num_pavimentos : null,
            'area_aproximada' => $formulario->area_aproximada !== null ? number_format((float) $formulario->area_aproximada, 2, '.', '') : null,
            'num_comodos' => $formulario->num_comodos !== null ? (int) $formulario->num_comodos : null,
            'num_dormitorios' => $formulario->num_dormitorios !== null ? (int) $formulario->num_dormitorios : null,
            'tempo_construcao_anos' => $formulario->tempo_construcao_anos !== null ? (int) $formulario->tempo_construcao_anos : null,
            'piso' => $this->normalizarValor($formulario->piso),
            'piso_especificacao' => $this->normalizarValor($formulario->piso_especificacao),
            'situacao_piso' => $this->normalizarValor($formulario->situacao_piso),
            'estrutura' => $this->normalizarValor($formulario->estrutura),
            'estrutura_especificacao' => $this->normalizarValor($formulario->estrutura_especificacao),
            'vedacao' => $this->normalizarValor($formulario->vedacao),
            'vedacao_especificacao' => $this->normalizarValor($formulario->vedacao_especificacao),
            'situacao_parede' => $this->normalizarValor($formulario->situacao_parede),
            'revestimento_externo' => $this->normalizarValor($formulario->revestimento_externo),
            'revestimento_externo_especificacao' => $this->normalizarValor($formulario->revestimento_externo_especificacao),
            'percentual_revestimento_externo' => $this->normalizarValor($formulario->percentual_revestimento_externo),
            'percentual_revestimento_interno' => $this->normalizarValor($formulario->percentual_revestimento_interno),
            'revestimento_interno' => $this->normalizarValor($formulario->revestimento_interno),
            'revestimento_interno_especificacao' => $this->normalizarValor($formulario->revestimento_interno_especificacao),
            'cobertura' => $this->normalizarValor($formulario->cobertura),
            'cobertura_especificacao' => $this->normalizarValor($formulario->cobertura_especificacao),
            'conservacao_cobertura' => $this->normalizarValor($formulario->conservacao_cobertura),
            'conservacao_edificacao' => $this->normalizarValor($formulario->conservacao_edificacao),
            'instalacao_eletrica' => $this->normalizarValor($formulario->instalacao_eletrica),
            'sanitario' => $this->normalizarValor($formulario->sanitario),
            'sanitario_especificacao' => $this->normalizarValor($formulario->sanitario_especificacao),
            'destino_esgoto_primario' => $this->normalizarValor($formulario->destino_esgoto_primario),
            'destino_esgoto_primario_especificacao' => $this->normalizarValor($formulario->destino_esgoto_primario_especificacao),
            'destino_aguas_servidas' => $this->normalizarValor($formulario->destino_aguas_servidas),
            'destino_aguas_servidas_especificacao' => $this->normalizarValor($formulario->destino_aguas_servidas_especificacao),
            'destino_lixo' => $this->normalizarValor($formulario->destino_lixo),
            'destino_lixo_especificacao' => $this->normalizarValor($formulario->destino_lixo_especificacao),
            'intervencao_parede' => $this->normalizarValor($formulario->intervencao_parede),
            'intervencao_coberta' => $this->normalizarValor($formulario->intervencao_coberta),
            'indicacao_atuacao' => $this->normalizarValor($formulario->indicacao_atuacao),
            'indicacao_demolicao' => $this->normalizarValor($formulario->indicacao_demolicao),
            'intervencao_piso' => $this->normalizarValor($formulario->intervencao_piso),
            'observacoes' => $this->normalizarTexto($formulario->observacoes),
            'motivo_remocao' => $this->normalizarValor($formulario->motivo_remocao),
            'motivo_remocao_especificacao' => $this->normalizarValor($formulario->motivo_remocao_especificacao),
            'encaminhamentos' => $this->normalizarValor($formulario->encaminhamentos),
            'grau_risco' => $this->normalizarValor($formulario->grau_risco),
            'analista_tecnico' => $this->normalizarTexto($formulario->analista_tecnico),
            'data_conclusao' => $formulario->data_conclusao instanceof CarbonInterface
                ? $formulario->data_conclusao->format('Y-m-d')
                : ($formulario->data_conclusao ? (string) $formulario->data_conclusao : null),
            'preenchido_em' => $formulario->preenchido_em instanceof CarbonInterface
                ? $formulario->preenchido_em->utc()->format('Y-m-d\TH:i:s\Z')
                : ($formulario->preenchido_em ? (string) $formulario->preenchido_em : null),
            'fotos' => $this->normalizarValor($formulario->fotos),
        ];

        $json = json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        return hash('sha256', (string) $json);
    }

    public function verificarIntegridade(Formulario $formulario): bool
    {
        if (empty($formulario->hash_documento)) {
            return false;
        }

        $hashAtual = $this->calcularHashDocumento($formulario);

        if (!hash_equals($formulario->hash_documento, $hashAtual)) {
            return false;
        }

        $formulario->loadMissing('assinaturas');
        foreach ($formulario->assinaturas as $assinatura) {
            if (empty($assinatura->hash_documento) || !hash_equals($assinatura->hash_documento, $hashAtual)) {
                return false;
            }
        }

        return true;
    }

    public function mascararTitular(?string $titular): string
    {
        $limpo = trim((string) $titular);
        if ($limpo === '') {
            return 'Não informado';
        }

        $partes = preg_split('/\s+/u', $limpo) ?: [];
        if (count($partes) === 1) {
            $inicio = mb_substr($partes[0], 0, 2, 'UTF-8');
            return $inicio . '***';
        }

        $mascaradas = [];
        foreach ($partes as $indice => $parte) {
            if ($indice === 0) {
                $mascaradas[] = $parte;
            } else {
                $mascaradas[] = mb_substr($parte, 0, 1, 'UTF-8') . '***';
            }
        }

        return implode(' ', $mascaradas);
    }

    public function montarDadosPublicos(Formulario $formulario): array
    {
        $formulario->loadMissing(['assinaturas', 'formularioOrigem']);
        $integro = $this->verificarIntegridade($formulario);
        // Quem confere um PDF antigo precisa saber que ele foi substituído.
        $retificacao = $formulario->retificacoes()
            ->whereNotNull('codigo_verificador')
            ->latest('assinado_em')
            ->first();
        $temAssinatura = $formulario->assinaturas->isNotEmpty();
        $valido = $integro && $temAssinatura;

        return [
            'valido' => $valido,
            'integro' => $integro,
            'status' => $formulario->status,
            'codigo_verificador' => $formulario->codigo_verificador,
            'hash_documento' => $formulario->hash_documento,
            'validacao_url' => $formulario->validacao_url,
            'assinado_em' => $formulario->assinado_em?->toIso8601String(),
            'vistoria' => [
                'id' => $formulario->id,
                'localidade' => $formulario->localidade,
                'setor' => $formulario->setor,
                'titular_mascarado' => $this->mascararTitular($formulario->titular),
                'grau_risco' => $formulario->grau_risco,
                'encaminhamentos' => $formulario->encaminhamentos,
                'data_conclusao' => $formulario->data_conclusao?->format('Y-m-d'),
                'preenchido_em' => $formulario->preenchido_em?->toIso8601String(),
                'formulario_origem_id' => $formulario->formulario_origem_id,
            ],
            'retifica_codigo' => $formulario->formularioOrigem?->codigo_verificador,
            'retificada_por' => $retificacao?->codigo_verificador,
            'assinaturas' => $formulario->assinaturas->map(function (Assinatura $assinatura) {
                return [
                    'papel' => $assinatura->papel,
                    'papel_label' => $assinatura->papel_label,
                    'nome_assinante' => $assinatura->nome_assinante,
                    'matricula' => $assinatura->matricula,
                    'cargo' => $assinatura->cargo,
                    'assinado_em' => $assinatura->assinado_em?->toIso8601String(),
                    'latitude' => $assinatura->latitude,
                    'longitude' => $assinatura->longitude,
                ];
            })->values()->all(),
        ];
    }

    private function gerarBloco(int $tamanho): string
    {
        $max = strlen(self::ALFABETO) - 1;
        $bloco = '';

        for ($i = 0; $i < $tamanho; $i++) {
            $bloco .= self::ALFABETO[random_int(0, $max)];
        }

        return $bloco;
    }

    private function normalizarTexto(?string $valor): ?string
    {
        if ($valor === null) {
            return null;
        }

        return trim($valor);
    }

    private function normalizarValor(mixed $valor): mixed
    {
        if (!is_array($valor)) {
            return $valor;
        }

        if (!array_is_list($valor)) {
            ksort($valor);
        }

        foreach ($valor as $chave => $item) {
            $valor[$chave] = $this->normalizarValor($item);
        }

        return $valor;
    }
}
