<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

/** Troca da própria senha (inclusive a temporária do primeiro acesso). */
class TrocarSenhaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'senha_atual' => 'required|string|current_password:sanctum',
            'nova_senha' => 'required|string|min:' . User::SENHA_MINIMA . '|confirmed|different:senha_atual',
        ];
    }

    public function messages(): array
    {
        return [
            'senha_atual.required' => 'Informe a senha atual.',
            'senha_atual.current_password' => 'A senha atual está incorreta.',
            'nova_senha.required' => 'Informe a nova senha.',
            'nova_senha.min' => 'A nova senha precisa ter pelo menos :min caracteres.',
            'nova_senha.confirmed' => 'A confirmação não confere com a nova senha.',
            'nova_senha.different' => 'A nova senha precisa ser diferente da atual.',
        ];
    }
}
