<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFormularioRequest;
use App\Http\Requests\UpdateFormularioRequest;
use App\Models\Formulario;
use App\Services\FormularioFotoService;
use App\Services\FormularioPdfService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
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
        $dados['status'] = Formulario::STATUS_RASCUNHO;

        // Reenvio do mesmo formulário (ex: resposta perdida por timeout e
        // reenviada pela fila offline do app): não duplica, e aplica os dados
        // do reenvio, que podem ter sido corrigidos pelo agente no meio tempo.
        $existente = $this->buscarPorChaveEnvio($dados);
        if ($existente) {
            return $this->respostaJaRecebido($existente, $dados);
        }

        try {
            // Na mesma transação do protocolo: se a criação falhar, o número
            // reservado volta e a sequência não fica com buraco.
            $formulario = DB::transaction(fn () => Formulario::create($dados));
        } catch (UniqueConstraintViolationException $e) {
            // Dois envios simultâneos com a mesma chave: o outro venceu.
            $existente = $this->buscarPorChaveEnvio($dados);
            if (!$existente) {
                throw $e;
            }
            return $this->respostaJaRecebido($existente, $dados);
        }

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
            'formulario' => $formulario->fresh(['assinaturas']),
        ], 201);
    }

    /** Vistoriador: só as próprias vistorias. Administrador: todas, com o autor. */
    public function index(Request $request)
    {
        $user = $request->user();
        Log::info('Buscando formulários para usuário: ' . $user->id);

        $formularios = Formulario::with(['assinaturas', 'user:id,name'])
            ->visivelPara($user)
            ->latest()
            ->get();

        return response()->json(['data' => $formularios]);
    }

    public function show(Request $request, $id)
    {
        $formulario = Formulario::with(['assinaturas', 'user:id,name'])
            ->visivelPara($request->user())
            ->findOrFail($id);

        return response()->json(['data' => $formulario]);
    }

    public function update(UpdateFormularioRequest $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);

        // Antes de gravar qualquer coisa: alterar uma vistoria assinada quebra o lacre.
        if ($formulario->esta_assinado) {
            return response()->json([
                'message' => 'Vistoria assinada não pode ser alterada. Utilize a retificação para criar uma nova versão.',
            ], 403);
        }

        // A chave de envio identifica a criação; não muda em edições.
        $formulario->update(Arr::except($request->dadosFormulario(), ['chave_envio']));

        $fotos = $this->fotoService->sincronizarDaRequisicao(
            $request,
            $formulario,
            substituirExistentes: true
        );
        $formulario->update(['fotos' => $fotos]);

        return response()->json([
            'message'    => 'Formulário atualizado com sucesso!',
            'formulario' => $formulario->fresh(['assinaturas']),
        ]);
    }

    public function destroy(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);

        if ($formulario->esta_assinado) {
            return response()->json([
                'message' => 'Vistoria assinada não pode ser excluída para preservar a trilha de auditoria.',
            ], 403);
        }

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
        $formulario = Formulario::visivelPara($request->user())->findOrFail($id);

        if (!$this->pdfService->existe($formulario)) {
            return response()->json(['message' => 'PDF não encontrado para esta vistoria.'], 404);
        }

        return $this->pdfService->respostaDownload($formulario);
    }

    public function deletePdf(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);

        if ($formulario->esta_assinado) {
            return response()->json([
                'message' => 'Não é possível excluir o PDF de uma vistoria já assinada.',
            ], 403);
        }

        $this->pdfService->remover($formulario);

        return response()->json(['message' => 'PDF excluído com sucesso!']);
    }

    public function uploadFotos(Request $request, $id)
    {
        $formulario = $this->buscarDoUsuario($request, $id);

        if ($formulario->esta_assinado) {
            return response()->json([
                'message' => 'Não é possível alterar fotos de uma vistoria já assinada.',
            ], 403);
        }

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

        if ($formulario->esta_assinado) {
            return response()->json([
                'message' => 'Não é possível remover fotos de uma vistoria já assinada.',
            ], 403);
        }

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

    private function buscarPorChaveEnvio(array $dados): ?Formulario
    {
        if (empty($dados['chave_envio'])) {
            return null;
        }

        return Formulario::doUsuario($dados['user_id'])
            ->where('chave_envio', $dados['chave_envio'])
            ->first();
    }

    private function respostaJaRecebido(Formulario $formulario, array $dados)
    {
        if ($formulario->esta_assinado) {
            return response()->json([
                'message' => 'Esta vistoria já foi recebida e assinada; as alterações não foram aplicadas. Utilize a retificação.',
            ], 409);
        }

        $formulario->update(Arr::except($dados, ['user_id', 'status', 'chave_envio']));

        return response()->json([
            'message'    => 'Formulário já havia sido recebido.',
            'formulario' => $formulario->fresh(['assinaturas']),
        ], 200);
    }

    /** Alterações (editar, excluir, PDF, fotos) só o dono faz, nem o administrador. */
    private function buscarDoUsuario(Request $request, mixed $id): Formulario
    {
        return Formulario::doUsuario($request->user()->id)->findOrFail($id);
    }
}
