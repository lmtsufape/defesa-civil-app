<?php

namespace App\Http\Controllers;

use App\Models\Formulario;
use App\Services\AutenticidadeService;
use Illuminate\Http\Request;

/**
 * Página pública aberta pelo QR code do PDF: qualquer pessoa confere, sem
 * login, se a vistoria existe, foi assinada e não foi alterada depois.
 * Mostra só os dados públicos (titular mascarado, sem endereço).
 */
class ValidacaoPublicaController extends Controller
{
    public function __construct(
        private readonly AutenticidadeService $autenticidadeService
    ) {
    }

    /** Sem código: campo para digitar o código impresso no documento. */
    public function buscar(Request $request)
    {
        $codigo = preg_replace('/[^A-Z0-9-]/', '', strtoupper((string) $request->query('codigo', '')));
        if ($codigo !== '') {
            return redirect()->route('validacao.publica', $codigo);
        }

        return view('validacao', ['codigo' => null, 'dados' => null]);
    }

    public function mostrar(string $codigo)
    {
        $codigoLimpo = strtoupper(trim($codigo));

        $formulario = Formulario::with(['assinaturas', 'formularioOrigem'])
            ->where('codigo_verificador', $codigoLimpo)
            ->first();

        if (!$formulario) {
            return response()->view('validacao', ['codigo' => $codigoLimpo, 'dados' => null], 404);
        }

        return view('validacao', [
            'codigo' => $codigoLimpo,
            'dados'  => $this->autenticidadeService->montarDadosPublicos($formulario),
        ]);
    }
}
