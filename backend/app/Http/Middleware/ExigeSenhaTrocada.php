<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Conta com senha temporária (criada ou redefinida pelo administrador) só usa
 * o próprio perfil até trocar a senha. O `code` deixa o app distinguir esta
 * recusa de um envio recusado de vez.
 */
class ExigeSenhaTrocada
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->deve_trocar_senha) {
            return response()->json([
                'message' => 'Troque a senha temporária antes de continuar.',
                'code' => 'troca_de_senha_obrigatoria',
            ], 403);
        }

        return $next($request);
    }
}
