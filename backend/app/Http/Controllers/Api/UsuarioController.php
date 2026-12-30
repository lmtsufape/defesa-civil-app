<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CriarUsuarioRequest;
use App\Http\Requests\RedefinirSenhaRequest;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * Gestão das contas pelo administrador (rotas com `can:gerenciar-usuarios`).
 * Conta não é excluída, só desativada: excluir apagaria as vistorias e as
 * assinaturas dela.
 */
class UsuarioController extends Controller
{
    public function index()
    {
        return response()->json(['data' => User::orderBy('name')->get()]);
    }

    public function store(CriarUsuarioRequest $request)
    {
        $dados = $request->validated();

        $usuario = new User([
            'name' => $dados['name'],
            'email' => $dados['email'],
            'password' => $dados['password'],
        ]);
        $usuario->perfil = $dados['perfil'] ?? User::PERFIL_VISTORIADOR;
        // O administrador sabe a senha: o novo usuário troca no primeiro acesso.
        $usuario->deve_trocar_senha = true;
        $usuario->save();

        return response()->json([
            'message' => 'Usuário cadastrado com sucesso!',
            'usuario' => $usuario,
        ], 201);
    }

    public function desativar(Request $request, User $usuario)
    {
        if ($usuario->is($request->user())) {
            return response()->json([
                'message' => 'Você não pode desativar a sua própria conta.',
            ], 403);
        }

        $usuario->forceFill(['ativo' => false])->save();
        // Encerra o acesso em todos os aparelhos.
        $usuario->tokens()->delete();

        return response()->json([
            'message' => 'Usuário desativado. As vistorias dele continuam no sistema.',
            'usuario' => $usuario,
        ]);
    }

    public function reativar(User $usuario)
    {
        $usuario->forceFill(['ativo' => true])->save();

        return response()->json([
            'message' => 'Usuário reativado.',
            'usuario' => $usuario,
        ]);
    }

    /** Para quem esqueceu a senha: o administrador define uma temporária. */
    public function redefinirSenha(RedefinirSenhaRequest $request, User $usuario)
    {
        if ($usuario->is($request->user())) {
            return response()->json([
                'message' => 'Para trocar a sua própria senha, use a troca de senha do perfil.',
            ], 403);
        }

        $usuario->forceFill([
            'password' => $request->validated('nova_senha'),
            'deve_trocar_senha' => true,
        ])->save();
        $usuario->tokens()->delete();

        return response()->json([
            'message' => 'Senha redefinida. O usuário vai trocá-la no próximo acesso.',
            'usuario' => $usuario,
        ]);
    }
}
