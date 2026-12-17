<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFormularioRequest;
use App\Http\Requests\UpdateFormularioRequest;
use App\Models\Formulario;
use App\Services\FormularioFotoService;
use App\Services\FormularioPdfService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class FormularioController extends Controller
{
    public function __construct(
        private readonly FormularioFotoService $fotoService,
        private readonly FormularioPdfService $pdfService,
    ) {}

    public function store(StoreFormularioRequest $request)
    {
        $dados = $request->dadosFormulario();
        $dados['user_id'] = $request->user()->id;

        $formulario = Formulario::create($dados);

        $fotos = $this->fotoService->sincronizarDaRequisicao(
            $request,
            $formulario,
            substituirExistentes: false
        );
        if (!empty($fotos)) {
            $formulario->update(['fotos' => $fotos]);
        }

        return response()->json([
            'message'    => 'Formulário recebido e salvo com sucesso!',
            'formulario' => $formulario->fresh(),
        ], 201);
    }

    public function index(Request $request)
    {
        Log::info('Buscando formulários para usuário: ' . $request->user()->id);

        $formularios = Formulario::doUsuario($request->user()->id)
            ->latest()
            ->get();

        return response()->json(['data' => $formularios]);
    }

    public function show(Request $request, $id)
    {
        return response()->json(['data' => $this->buscarDoUsuario($request, $id)]);
    }

    public function update(UpdateFormularioRequest $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);
        $formulario->update($request->dadosFormulario());

        $fotos = $this->fotoService->sincronizarDaRequisicao(
            $request,
            $formulario,
            substituirExistentes: true
        );
        $formulario->update(['fotos' => $fotos]);

        return response()->json([
            'message'    => 'Formulário atualizado com sucesso!',
            'formulario' => $formulario->fresh(),
        ]);
    }

    public function destroy(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);

        $this->pdfService->remover($formulario, limparColuna: false);
        $this->fotoService->removerTodas($formulario);
        $formulario->delete();

        return response()->json([
            'message' => 'Formulário e arquivos associados excluídos com sucesso!',
        ]);
    }

    public function uploadPdf(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);

        if ($request->hasFile('pdf')) {
            $request->validate(['pdf' => 'required|file|mimes:pdf|max:20480']);
            $savedPath = $this->pdfService->salvarArquivo($request->file('pdf'), $formulario);
        } elseif ($request->filled('pdf_base64')) {
            $savedPath = $this->pdfService->salvarBase64($request->input('pdf_base64'), $formulario);
            if (!$savedPath) {
                return response()->json(['message' => 'Arquivo PDF em base64 inválido.'], 422);
            }
        } else {
            return response()->json([
                'message' => 'Nenhum PDF fornecido. Envie um arquivo no campo "pdf" ou uma string base64 no campo "pdf_base64".',
            ], 422);
        }

        return response()->json([
            'message'  => 'PDF da vistoria salvo com sucesso!',
            'pdf_path' => $savedPath,
            'pdf_url'  => asset('storage/' . $savedPath),
        ]);
    }

    public function downloadPdf(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);

        if (!$this->pdfService->existe($formulario)) {
            return response()->json(['message' => 'PDF não encontrado para esta vistoria.'], 404);
        }

        return $this->pdfService->respostaDownload($formulario);
    }

    public function deletePdf(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);
        $this->pdfService->remover($formulario);

        return response()->json(['message' => 'PDF excluído com sucesso!']);
    }

    public function uploadFotos(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);
        $append = $request->boolean('append');

        $fotosAtualizadas = $this->fotoService->sincronizarDaRequisicao(
            $request,
            $formulario,
            substituirExistentes: !$append,
            append: $append
        );

        $formulario->update(['fotos' => $fotosAtualizadas]);

        return response()->json([
            'message'    => 'Fotos salvas com sucesso!',
            'total'      => $this->fotoService->contar($fotosAtualizadas),
            'fotos'      => $formulario->fotos,
            'fotos_urls' => $formulario->fotos_urls,
        ]);
    }

    public function deleteFoto(Request $request, $id, $campo)
    {
        $formulario = $this->buscarDoUsuario($request, $id);
        $indice = $request->query('index', $request->input('index'));

        $resultado = $this->fotoService->remover(
            $formulario,
            $campo,
            $indice !== null ? (int) $indice : null
        );

        if ($resultado === 'campo_nao_encontrado') {
            return response()->json(['message' => "Foto '{$campo}' não encontrada."], 404);
        }
        if ($resultado === 'indice_nao_encontrado') {
            return response()->json(['message' => "Foto '{$campo}' no índice {$indice} não encontrada."], 404);
        }

        return response()->json([
            'message'    => "Foto '{$campo}' removida com sucesso!",
            'fotos'      => $formulario->fotos,
            'fotos_urls' => $formulario->fotos_urls,
        ]);
    }

    private function buscarDoUsuario(Request $request, mixed $id): Formulario
    {
        return Formulario::doUsuario($request->user()->id)->findOrFail($id);
    }
}