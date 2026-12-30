<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assinatura;
use App\Models\Formulario;
use App\Services\AutenticidadeService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AssinaturaController extends Controller
{
    public function __construct(
        private readonly AutenticidadeService $autenticidadeService
    ) {
    }

    public function assinar(Request $request, $id)
    {
        $validated = $request->validate([
            'password'       => 'required|string',
            'papel'          => 'sometimes|string|in:analista_tecnico,chefia_gerente',
            'nome_assinante' => 'nullable|string|max:255',
            'matricula'      => 'nullable|string|max:50',
            'cargo'          => 'nullable|string|max:100',
            'latitude'       => 'nullable|numeric|between:-90,90|required_with:longitude',
            'longitude'      => 'nullable|numeric|between:-180,180|required_with:latitude',
            'dispositivo'    => 'nullable|string|max:255',
        ]);

        $user = $request->user();
        $papel = $validated['papel'] ?? Assinatura::PAPEL_ANALISTA;

        if ($papel === Assinatura::PAPEL_CHEFIA) {
            $permissao = Gate::forUser($user)->inspect('homologar-vistorias');
            if ($permissao->denied()) {
                return response()->json(['message' => $permissao->message()], 403);
            }
        }

        if (!Hash::check($validated['password'], $user->password)) {
            return response()->json([
                'message' => 'Senha incorreta. Não foi possível confirmar a assinatura.',
            ], 422);
        }

        if ($papel === Assinatura::PAPEL_ANALISTA) {
            $formulario = Formulario::doUsuario($user->id)->findOrFail($id);
        } else {
            $formulario = Formulario::findOrFail($id);
        }

        try {
            $resultado = DB::transaction(function () use ($formulario, $user, $papel, $validated, $request) {
                $locked = Formulario::where('id', $formulario->id)->lockForUpdate()->firstOrFail();

                if ($papel === Assinatura::PAPEL_CHEFIA && !$locked->esta_assinado) {
                    return ['erro' => [
                        'status' => 422,
                        'message' => 'A vistoria precisa ser assinada pelo analista técnico antes da homologação pela chefia.',
                    ]];
                }

                $assinaturaAnalista = Assinatura::where('formulario_id', $locked->id)
                    ->where('papel', Assinatura::PAPEL_ANALISTA)
                    ->first();

                if ($papel === Assinatura::PAPEL_CHEFIA) {
                    if (!$assinaturaAnalista) {
                        return ['erro' => [
                            'status' => 422,
                            'message' => 'A vistoria precisa possuir assinatura válida do analista técnico antes da homologação.',
                        ]];
                    }

                    // Nem o administrador homologa a própria vistoria.
                    if ((int) $locked->user_id === (int) $user->id
                        || (int) $assinaturaAnalista->user_id === (int) $user->id) {
                        return ['erro' => [
                            'status' => 403,
                            'message' => 'Você não pode homologar a sua própria vistoria.',
                        ]];
                    }

                    if ($locked->retificacoes()->exists()) {
                        return ['erro' => [
                            'status' => 409,
                            'message' => 'Esta vistoria foi retificada. Homologue a versão nova.',
                        ]];
                    }

                    if (!$this->autenticidadeService->verificarIntegridade($locked)) {
                        return ['erro' => [
                            'status' => 409,
                            'message' => 'Não é possível homologar: a integridade do documento assinado está comprometida.',
                        ]];
                    }
                }

                $jaAssinouPapel = Assinatura::where('formulario_id', $locked->id)
                    ->where('papel', $papel)
                    ->exists();

                if ($jaAssinouPapel) {
                    return ['erro' => [
                        'status' => 409,
                        'message' => 'Esta vistoria já possui assinatura registrada para este papel.',
                    ]];
                }

                $agora = now();

                if (empty($locked->codigo_verificador) || empty($locked->hash_documento)) {
                    $codigoVerificador = $this->autenticidadeService->gerarCodigoVerificador();
                    $hashDocumento = $this->autenticidadeService->calcularHashDocumento($locked);

                    $locked->update([
                        'status' => Formulario::STATUS_ASSINADO,
                        'codigo_verificador' => $codigoVerificador,
                        'hash_documento' => $hashDocumento,
                        'assinado_em' => $agora,
                    ]);
                } else {
                    $hashDocumento = $locked->hash_documento;

                    if ($papel === Assinatura::PAPEL_CHEFIA) {
                        $locked->update([
                            'status' => Formulario::STATUS_HOMOLOGADO,
                        ]);
                    }
                }

                $nomeAssinante = trim((string) ($validated['nome_assinante'] ?? ''));
                $cargo = trim((string) ($validated['cargo'] ?? ''));
                $matricula = trim((string) ($validated['matricula'] ?? ''));
                $dispositivo = trim((string) ($validated['dispositivo'] ?? ''));

                $assinatura = Assinatura::create([
                    'formulario_id' => $locked->id,
                    'user_id' => $user->id,
                    'papel' => $papel,
                    'nome_assinante' => $nomeAssinante !== '' ? $nomeAssinante : $user->name,
                    'matricula' => $matricula !== '' ? $matricula : null,
                    'cargo' => $cargo !== '' ? $cargo : ($papel === Assinatura::PAPEL_CHEFIA ? 'Chefia / Gerente' : 'Analista Técnico'),
                    'hash_documento' => $hashDocumento,
                    'assinado_em' => $agora,
                    'latitude' => $validated['latitude'] ?? null,
                    'longitude' => $validated['longitude'] ?? null,
                    'ip_address' => $request->ip(),
                    'dispositivo' => $dispositivo !== '' ? $dispositivo : $request->userAgent(),
                ]);

                return [
                    'assinatura' => $assinatura,
                    // Com o autor: o app do administrador mostra de quem é a vistoria homologada.
                    'formulario' => $locked->fresh(['assinaturas', 'user:id,name']),
                ];
            });
        } catch (UniqueConstraintViolationException) {
            return response()->json([
                'message' => 'Esta vistoria já possui assinatura registrada para este papel.',
            ], 409);
        }

        if (isset($resultado['erro'])) {
            return response()->json([
                'message' => $resultado['erro']['message'],
            ], $resultado['erro']['status']);
        }

        $formularioAtualizado = $resultado['formulario'];

        return response()->json([
            'message' => $papel === Assinatura::PAPEL_CHEFIA
                ? 'Vistoria homologada pela chefia com sucesso!'
                : 'Vistoria assinada e lacrada com sucesso!',
            'assinatura' => $resultado['assinatura'],
            'autenticidade' => [
                'status' => $formularioAtualizado->status,
                'codigo_verificador' => $formularioAtualizado->codigo_verificador,
                'hash_documento' => $formularioAtualizado->hash_documento,
                'validacao_url' => $formularioAtualizado->validacao_url,
                'assinado_em' => $formularioAtualizado->assinado_em?->toIso8601String(),
            ],
            'formulario' => $formularioAtualizado,
        ], 201);
    }

    /** Fila do administrador: vistorias de outros aguardando homologação, das assinadas há mais tempo. */
    public function pendentesDeHomologacao(Request $request)
    {
        $formularios = Formulario::with(['assinaturas', 'user:id,name'])
            ->aguardandoHomologacao()
            ->where('user_id', '!=', $request->user()->id)
            ->oldest('assinado_em')
            ->get();

        return response()->json(['data' => $formularios]);
    }

    public function listarAssinaturas(Request $request, $id)
    {
        $formulario = Formulario::with('assinaturas')
            ->visivelPara($request->user())
            ->findOrFail($id);

        return response()->json([
            'status' => $formulario->status,
            'esta_assinado' => $formulario->esta_assinado,
            'integro' => $formulario->esta_assinado
                ? $this->autenticidadeService->verificarIntegridade($formulario)
                : null,
            'codigo_verificador' => $formulario->codigo_verificador,
            'hash_documento' => $formulario->hash_documento,
            'validacao_url' => $formulario->validacao_url,
            'assinado_em' => $formulario->assinado_em?->toIso8601String(),
            'assinaturas' => $formulario->assinaturas,
        ]);
    }

    public function retificar(Request $request, $id)
    {
        $origem = Formulario::doUsuario($request->user()->id)->findOrFail($id);

        if (!$origem->esta_assinado) {
            return response()->json([
                'message' => 'Apenas vistorias já assinadas precisam de retificação. Esta vistoria ainda pode ser editada diretamente.',
            ], 422);
        }

        $nova = DB::transaction(function () use ($origem) {
            // Protocolo e chave de envio são únicos: a retificação é uma nova
            // vistoria e recebe um protocolo próprio ao ser criada.
            $clone = $origem->replicate([
                'protocolo',
                'chave_envio',
                'status',
                'codigo_verificador',
                'hash_documento',
                'assinado_em',
                'pdf_path',
                'fotos',
                'formulario_origem_id',
            ]);

            $clone->status = Formulario::STATUS_RASCUNHO;
            $clone->codigo_verificador = null;
            $clone->hash_documento = null;
            $clone->assinado_em = null;
            $clone->pdf_path = null;
            $clone->fotos = null;
            $clone->formulario_origem_id = $origem->id;
            $clone->save();

            $fotosClonadas = $this->clonarFotosNoStorage($origem->fotos, $clone->id);
            if ($fotosClonadas !== null) {
                $clone->update(['fotos' => $fotosClonadas]);
            }

            return $clone;
        });

        return response()->json([
            'message' => 'Retificação criada em modo rascunho com sucesso!',
            'formulario' => $nova->fresh(['assinaturas']),
        ], 201);
    }

    public function validarApi(Request $request, string $codigo)
    {
        $codigoLimpo = strtoupper(trim($codigo));

        // Aberto no navegador (ex: QR code de um PDF antigo, que apontava para
        // cá): mostra a página de verificação. Sistemas continuam recebendo JSON.
        if (in_array('text/html', $request->getAcceptableContentTypes(), true)) {
            return redirect()->route('validacao.publica', $codigoLimpo);
        }

        $formulario = Formulario::with('assinaturas')
            ->where('codigo_verificador', $codigoLimpo)
            ->first();

        if (!$formulario) {
            return response()->json([
                'valido' => false,
                'message' => 'Código verificador não encontrado.',
            ], 404);
        }

        return response()->json(
            $this->autenticidadeService->montarDadosPublicos($formulario)
        );
    }

    private function clonarFotosNoStorage(mixed $fotosOrigem, int $novoFormularioId): ?array
    {
        if (!is_array($fotosOrigem)) {
            return null;
        }

        $resultado = [];
        foreach ($fotosOrigem as $campo => $valor) {
            if (is_string($valor) && $valor !== '') {
                $copiado = $this->copiarArquivoFoto($valor, $campo, $novoFormularioId);
                if ($copiado !== null) {
                    $resultado[$campo] = $copiado;
                }
            } elseif (is_array($valor)) {
                $lista = [];
                foreach ($valor as $path) {
                    if (is_string($path) && $path !== '') {
                        $copiado = $this->copiarArquivoFoto($path, $campo, $novoFormularioId);
                        if ($copiado !== null) {
                            $lista[] = $copiado;
                        }
                    }
                }
                if (!empty($lista)) {
                    $resultado[$campo] = $lista;
                }
            }
        }

        return $resultado;
    }

    private function copiarArquivoFoto(string $caminhoOrigem, string $campo, int $novoFormularioId): ?string
    {
        if (!Storage::disk('public')->exists($caminhoOrigem)) {
            return null;
        }

        $ext = pathinfo($caminhoOrigem, PATHINFO_EXTENSION) ?: 'jpg';
        $safeCampo = preg_replace('/[^a-zA-Z0-9_-]/', '_', $campo);
        $novoCaminho = "vistorias/fotos/vistoria_{$novoFormularioId}_{$safeCampo}_" . time() . '_' . Str::random(6) . ".{$ext}";

        Storage::disk('public')->copy($caminhoOrigem, $novoCaminho);

        return $novoCaminho;
    }
}
