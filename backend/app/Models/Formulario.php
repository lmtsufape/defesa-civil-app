<?php

namespace App\Models;

use App\Services\ProtocoloService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Formulario extends Model
{
    public const STATUS_RASCUNHO = 'rascunho';
    public const STATUS_ASSINADO = 'assinado';
    public const STATUS_HOMOLOGADO = 'homologado';

    protected $fillable = [
        'user_id',
        'chave_envio',
        'status',
        'localidade',
        'setor',
        'titular',
        'endereco',
        'numero',

        'localizacao',
        'causas_problemas',

        'num_pavimentos',
        'area_aproximada',
        'num_comodos',
        'num_dormitorios',
        'tempo_construcao_anos',
        'piso',
        'piso_especificacao',
        'situacao_piso',
        'estrutura',
        'estrutura_especificacao',
        'vedacao',
        'vedacao_especificacao',
        'situacao_parede',

        'revestimento_externo',
        'revestimento_externo_especificacao',
        'percentual_revestimento_externo',
        'percentual_revestimento_interno',
        'revestimento_interno',
        'revestimento_interno_especificacao',
        'cobertura',
        'cobertura_especificacao',

        'conservacao_cobertura',
        'conservacao_edificacao',
        'instalacao_eletrica',
        'sanitario',
        'sanitario_especificacao',

        'destino_esgoto_primario',
        'destino_esgoto_primario_especificacao',
        'destino_aguas_servidas',
        'destino_aguas_servidas_especificacao',
        'destino_lixo',
        'destino_lixo_especificacao',

        'intervencao_parede',
        'intervencao_coberta',
        'indicacao_atuacao',
        'indicacao_demolicao',
        'intervencao_piso',

        'observacoes',

        'motivo_remocao',
        'motivo_remocao_especificacao',
        'encaminhamentos',

        'grau_risco',

        'analista_tecnico',
        'chefia_gerente',
        'data_conclusao',

        'preenchido_em',
        'pdf_path',
        'fotos',

        'codigo_verificador',
        'hash_documento',
        'assinado_em',
        'formulario_origem_id',
    ];

    protected $appends = [
        'pdf_url',
        'fotos_urls',
        'validacao_url',
        'esta_assinado',
    ];

    protected $casts = [
        'localizacao' => 'array',
        'causas_problemas' => 'array',
        'piso' => 'array',
        'piso_especificacao' => 'array',
        'situacao_piso' => 'array',
        'estrutura' => 'array',
        'estrutura_especificacao' => 'array',
        'vedacao' => 'array',
        'vedacao_especificacao' => 'array',
        'situacao_parede' => 'array',
        'revestimento_externo' => 'array',
        'revestimento_externo_especificacao' => 'array',
        'percentual_revestimento_externo' => 'array',
        'percentual_revestimento_interno' => 'array',
        'revestimento_interno' => 'array',
        'revestimento_interno_especificacao' => 'array',
        'cobertura' => 'array',
        'cobertura_especificacao' => 'array',
        'conservacao_cobertura' => 'array',
        'conservacao_edificacao' => 'array',
        'instalacao_eletrica' => 'array',
        'sanitario' => 'array',
        'sanitario_especificacao' => 'array',
        'destino_esgoto_primario' => 'array',
        'destino_esgoto_primario_especificacao' => 'array',
        'destino_aguas_servidas' => 'array',
        'destino_aguas_servidas_especificacao' => 'array',
        'destino_lixo' => 'array',
        'destino_lixo_especificacao' => 'array',
        'intervencao_parede' => 'array',
        'intervencao_coberta' => 'array',
        'indicacao_atuacao' => 'array',
        'indicacao_demolicao' => 'array',
        'intervencao_piso' => 'array',
        'motivo_remocao' => 'array',
        'motivo_remocao_especificacao' => 'array',
        'encaminhamentos' => 'array',
        'grau_risco' => 'array',
        'fotos' => 'array',
        'preenchido_em' => 'datetime',
        'data_conclusao' => 'date',
        'assinado_em' => 'datetime',
    ];

    /**
     * Toda vistoria nova ganha o protocolo oficial. Ele não está no
     * `$fillable`: o app não consegue enviar nem alterar o número.
     */
    protected static function booted(): void
    {
        static::creating(function (Formulario $formulario) {
            $formulario->protocolo ??= app(ProtocoloService::class)->gerar();
        });
    }

    public function getPdfUrlAttribute(): ?string
    {
        if (!$this->pdf_path) {
            return null;
        }
        return asset('storage/' . $this->pdf_path);
    }

    public function getFotosUrlsAttribute(): array
    {
        if (!is_array($this->fotos)) {
            return [];
        }

        $urls = [];
        foreach ($this->fotos as $campo => $valor) {
            if (is_string($valor) && $valor !== '') {
                $urls[$campo] = asset('storage/' . $valor);
                continue;
            }

            if (is_array($valor)) {
                $lista = array_values(array_filter(
                    array_map(
                        fn ($path) => is_string($path) && $path !== '' ? asset('storage/' . $path) : null,
                        $valor
                    )
                ));
                if (!empty($lista)) {
                    $urls[$campo] = $lista;
                }
            }
        }

        return $urls;
    }

    public function getValidacaoUrlAttribute(): ?string
    {
        if (!$this->codigo_verificador) {
            return null;
        }

        $frontendUrl = config('app.frontend_url');
        if (!empty($frontendUrl)) {
            return rtrim((string) $frontendUrl, '/') . '/validar/' . $this->codigo_verificador;
        }

        return route('validacao.publica', $this->codigo_verificador);
    }

    public function getEstaAssinadoAttribute(): bool
    {
        return in_array($this->status, [self::STATUS_ASSINADO, self::STATUS_HOMOLOGADO], true)
            || !empty($this->codigo_verificador);
    }

    public function scopeDoUsuario(Builder $query, int $userId): Builder
    {
        return $query->where('user_id', $userId);
    }

    /**
     * Assinadas pelo vistoriador e ainda sem homologação. A retificada fica de
     * fora: quem homologa deve homologar a versão nova.
     */
    public function scopeAguardandoHomologacao(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_ASSINADO)->whereDoesntHave('retificacoes');
    }

    /**
     * O que o usuário pode abrir (só leitura): o vistoriador, só as próprias
     * vistorias; o administrador, todas, porque é ele quem homologa.
     */
    public function scopeVisivelPara(Builder $query, User $user): Builder
    {
        return $user->ehAdministrador() ? $query : $query->doUsuario($user->id);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function assinaturas(): HasMany
    {
        return $this->hasMany(Assinatura::class)->orderBy('assinado_em');
    }

    public function formularioOrigem(): BelongsTo
    {
        return $this->belongsTo(self::class, 'formulario_origem_id');
    }

    public function retificacoes(): HasMany
    {
        return $this->hasMany(self::class, 'formulario_origem_id');
    }
}
