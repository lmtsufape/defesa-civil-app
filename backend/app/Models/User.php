<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

/**
 * `perfil`, `ativo` e `deve_trocar_senha` ficam fora do Fillable de propósito:
 * só mudam por atribuição explícita no código, nunca a partir dos dados de uma
 * requisição (senão um cadastro poderia se promover a administrador).
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    public const PERFIL_VISTORIADOR = 'vistoriador';
    public const PERFIL_ADMINISTRADOR = 'administrador';

    /** Tamanho mínimo de senha: cadastro, redefinição e troca. */
    public const SENHA_MINIMA = 8;

    /**
     * Os mesmos padrões da tabela, para a conta recém-criada já sair com eles
     * (ex: na resposta do cadastro) sem precisar ser recarregada do banco.
     */
    protected $attributes = [
        'perfil' => self::PERFIL_VISTORIADOR,
        'ativo' => true,
        'deve_trocar_senha' => false,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'ativo' => 'boolean',
            'deve_trocar_senha' => 'boolean',
        ];
    }

    public function ehAdministrador(): bool
    {
        return $this->perfil === self::PERFIL_ADMINISTRADOR;
    }
}
