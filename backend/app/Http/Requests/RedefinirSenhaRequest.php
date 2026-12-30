<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

/** Senha temporária definida pelo administrador (a rota já exige `can:gerenciar-usuarios`). */
class RedefinirSenhaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'nova_senha' => 'required|string|min:' . User::SENHA_MINIMA,
        ];
    }

    public function messages(): array
    {
        return [
            'nova_senha.required' => 'Informe a nova senha.',
            'nova_senha.min' => 'A nova senha precisa ter pelo menos :min caracteres.',
        ];
    }
}
