<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Arr;

abstract class FormularioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    abstract protected function regraObrigatoria(): string;

    public function rules(): array
    {
        $obrigatoria = $this->regraObrigatoria();

        return [
            'localidade'                           => $obrigatoria,
            'setor'                                => 'nullable|string|max:255',
            'titular'                              => $obrigatoria,
            'endereco'                             => $obrigatoria,
            'numero'                               => 'nullable|string|max:20',

            'localizacao'                          => 'nullable',
            'causas_problemas'                     => 'nullable',

            'num_pavimentos'                       => 'nullable|integer',
            'area_aproximada'                      => 'nullable|numeric',
            'num_comodos'                          => 'nullable|integer',
            'num_dormitorios'                      => 'nullable|integer',
            'tempo_construcao_anos'                => 'nullable|integer',
            'piso'                                 => 'nullable',
            'piso_especificacao'                   => 'nullable',
            'situacao_piso'                        => 'nullable',
            'estrutura'                            => 'nullable',
            'estrutura_especificacao'              => 'nullable',
            'vedacao'                              => 'nullable',
            'vedacao_especificacao'                => 'nullable',
            'situacao_parede'                      => 'nullable',

            'revestimento_externo'                 => 'nullable',
            'revestimento_externo_especificacao'   => 'nullable',
            'percentual_revestimento_externo'      => 'nullable',
            'percentual_revestimento_interno'      => 'nullable',
            'revestimento_interno'                 => 'nullable',
            'revestimento_interno_especificacao'   => 'nullable',
            'cobertura'                            => 'nullable',
            'cobertura_especificacao'              => 'nullable',

            'conservacao_cobertura'                => 'nullable',
            'conservacao_edificacao'               => 'nullable',
            'instalacao_eletrica'                  => 'nullable',
            'sanitario'                            => 'nullable',
            'sanitario_especificacao'              => 'nullable',

            'destino_esgoto_primario'              => 'nullable',
            'destino_esgoto_primario_especificacao'=> 'nullable',
            'destino_aguas_servidas'               => 'nullable',
            'destino_aguas_servidas_especificacao' => 'nullable',
            'destino_lixo'                         => 'nullable',
            'destino_lixo_especificacao'           => 'nullable',

            'intervencao_parede'                   => 'nullable',
            'intervencao_coberta'                  => 'nullable',
            'indicacao_atuacao'                    => 'nullable',
            'indicacao_demolicao'                  => 'nullable',
            'intervencao_piso'                     => 'nullable',

            'observacoes'                          => 'nullable|string',

            'motivo_remocao'                       => 'nullable',
            'motivo_remocao_especificacao'         => 'nullable',
            'encaminhamentos'                      => 'nullable',

            'grau_risco'                           => 'nullable',

            'analista_tecnico'                     => 'nullable|string|max:255',
            'chefia_gerente'                       => 'nullable|string|max:255',
            'data_conclusao'                       => 'nullable|date',

            'preenchido_em'                        => 'nullable|date',
            'pdf_path'                             => 'nullable|string',
            'fotos'                                => 'nullable',
        ];
    }

    /**
     * Retorna os campos validados sem `fotos`, que é gerenciado pelo FormularioFotoService.
     */
    public function dadosFormulario(): array
    {
        return Arr::except($this->validated(), ['fotos']);
    }
}

