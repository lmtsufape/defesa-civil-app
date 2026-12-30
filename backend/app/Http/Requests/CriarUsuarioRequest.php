<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Cadastro de usuário pelo administrador (a rota já exige `can:gerenciar-usuarios`). */
class CriarUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => trim((string) $this->input('name')),
            'email' => trim((string) $this->input('email')),
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users,email',
            'password' => 'required|string|min:' . User::SENHA_MINIMA,
            'perfil' => ['sometimes', 'string', Rule::in([User::PERFIL_VISTORIADOR, User::PERFIL_ADMINISTRADOR])],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Informe o nome.',
            'name.max' => 'O nome pode ter no máximo :max caracteres.',
            'email.required' => 'Informe o e-mail.',
            'email.email' => 'O e-mail informado não é válido.',
            'email.max' => 'O e-mail pode ter no máximo :max caracteres.',
            'email.unique' => 'Já existe uma conta com este e-mail.',
            'password.required' => 'Informe a senha.',
            'password.min' => 'A senha precisa ter pelo menos :min caracteres.',
            'perfil.in' => 'Perfil inválido. Use vistoriador ou administrador.',
        ];
    }
}
