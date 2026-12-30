<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\TrocarSenhaRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{

    public function login(Request $request)
    {

        $request->validate([
            'email' => 'required|email',
            'password' => 'required',
        ]);

        $credentials = $request->only('email', 'password');

        if (Auth::attempt($credentials)) {

            $user = Auth::user();

            // A senha confere, mas a conta foi desativada pelo administrador.
            if (!$user->ativo) {
                return response()->json([
                    'message' => 'Esta conta está desativada. Procure o administrador do sistema.',
                    'code' => 'conta_desativada',
                ], 403);
            }

            $token = $user->createToken('app-token')->plainTextToken;

            return response()->json([
                'message' => 'Login realizado com sucesso!',
                'user' => $user,
                'token' => $token
            ]);
        }

        return response()->json([
            'message' => 'Credenciais inválidas. E-mail ou senha incorretos.'
        ], 401);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Logout realizado com sucesso!'
        ]);
    }

    public function trocarSenha(TrocarSenhaRequest $request)
    {
        $user = $request->user();

        $user->forceFill([
            'password' => $request->validated('nova_senha'),
            'deve_trocar_senha' => false,
        ])->save();

        // Encerra o acesso dos outros aparelhos; o deste continua.
        $tokenAtual = $user->currentAccessToken();
        $user->tokens()
            ->when($tokenAtual instanceof PersonalAccessToken, fn ($query) => $query->whereKeyNot($tokenAtual->getKey()))
            ->delete();

        return response()->json([
            'message' => 'Senha alterada com sucesso!',
            'user' => $user,
        ]);
    }
}
