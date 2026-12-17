<?php

namespace App\Services;

use App\Models\Formulario;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class FormularioFotoService
{
    public function sincronizarDaRequisicao(
        Request $request,
        Formulario $formulario,
        bool $substituirExistentes,
        bool $append = false
    ): array {
        $fotosAtuais = is_array($formulario->fotos) ? $formulario->fotos : [];
        $entradasTexto = $this->extrairEntradasTexto($request);

        foreach ($entradasTexto as $campo => $valor) {
            $comoArray = is_array($valor);
            $itens = $comoArray ? $valor : [$valor];
            $novosCaminhos = $this->resolverCaminhosTexto($itens, $campo, $formulario->id);

            $fotosAtuais = $this->aplicarCaminhosNoCampo(
                $fotosAtuais,
                $campo,
                $novosCaminhos,
                comoArray: $comoArray,
                substituirExistentes: $substituirExistentes,
                append: $append
            );
        }

        foreach ($request->allFiles() as $campo => $fileOrFiles) {
            $comoArray = is_array($fileOrFiles);
            $arquivos = $comoArray ? $fileOrFiles : [$fileOrFiles];
            $novosCaminhos = [];

            foreach ($arquivos as $file) {
                if ($file instanceof UploadedFile) {
                    $novosCaminhos[] = $this->storeUploadedFile($file, $campo, $formulario->id);
                }
            }

            if (!empty($novosCaminhos)) {
                $fotosAtuais = $this->aplicarCaminhosNoCampo(
                    $fotosAtuais,
                    $campo,
                    $novosCaminhos,
                    comoArray: $comoArray,
                    substituirExistentes: $substituirExistentes,
                    append: $append
                );
            }
        }

        return $fotosAtuais;
    }

    /**
     * Remove uma foto específica (por índice) ou todo o campo de fotos do formulário.
     *
     * @return 'ok'|'campo_nao_encontrado'|'indice_nao_encontrado'
     */
    public function remover(Formulario $formulario, string $campo, ?int $indice = null): string
    {
        $fotosAtuais = is_array($formulario->fotos) ? $formulario->fotos : [];

        if (empty($fotosAtuais[$campo])) {
            return 'campo_nao_encontrado';
        }

        if ($indice !== null && is_array($fotosAtuais[$campo])) {
            $lista = array_values($fotosAtuais[$campo]);
            if (!array_key_exists($indice, $lista)) {
                return 'indice_nao_encontrado';
            }
            $this->deleteStoredPaths($lista[$indice]);
            array_splice($lista, $indice, 1);

            if (empty($lista)) {
                unset($fotosAtuais[$campo]);
            } else {
                $fotosAtuais[$campo] = $lista;
            }
        } else {
            $this->deleteStoredPaths($fotosAtuais[$campo]);
            unset($fotosAtuais[$campo]);
        }

        $formulario->update(['fotos' => $fotosAtuais]);

        return 'ok';
    }

    public function removerTodas(Formulario $formulario): void
    {
        if (!is_array($formulario->fotos)) {
            return;
        }

        foreach ($formulario->fotos as $fotoPath) {
            $this->deleteStoredPaths($fotoPath);
        }
    }

    public function contar(array $fotos): int
    {
        $total = 0;
        foreach ($fotos as $valor) {
            $total += count($this->normalizePaths($valor));
        }

        return $total;
    }

    private function extrairEntradasTexto(Request $request): array
    {
        $entradasTexto = [];

        foreach ($request->all() as $campo => $valor) {
            if ($campo === 'fotos') {
                continue;
            }
            if ($this->ehEntradaDeFoto($campo, $valor)) {
                $entradasTexto[$campo] = $valor;
            }
        }

        $fotosInput = $request->input('fotos');
        if (is_array($fotosInput)) {
            foreach ($fotosInput as $campo => $valor) {
                if (is_string($campo) && $this->ehEntradaDeFoto($campo, $valor, aceitarCaminhoRelativo: true)) {
                    $entradasTexto[$campo] = $valor;
                }
            }
        }

        return $entradasTexto;
    }

    private function resolverCaminhosTexto(array $itens, string $campo, int $formularioId): array
    {
        $caminhos = [];

        foreach ($itens as $item) {
            if (!is_string($item) || $item === '') {
                continue;
            }
            if (str_starts_with($item, 'data:image/')) {
                $salvo = $this->saveBase64Image($item, $campo, $formularioId);
                if ($salvo) {
                    $caminhos[] = $salvo;
                }
            } else {
                $existente = $this->extrairCaminhoFotoExistente($item);
                if ($existente) {
                    $caminhos[] = $existente;
                }
            }
        }

        return $caminhos;
    }

    private function ehEntradaDeFoto(string $campo, mixed $valor, bool $aceitarCaminhoRelativo = false): bool
    {
        if (is_string($valor)) {
            if (str_starts_with($valor, 'data:image/')) {
                return true;
            }
            return $aceitarCaminhoRelativo && $this->extrairCaminhoFotoExistente($valor) !== null;
        }

        if (!is_array($valor)) {
            return false;
        }

        if (str_starts_with($campo, 'imagem')) {
            return true;
        }

        foreach ($valor as $item) {
            if (
                is_string($item) &&
                (str_starts_with($item, 'data:image/') ||
                    ($aceitarCaminhoRelativo && $this->extrairCaminhoFotoExistente($item) !== null))
            ) {
                return true;
            }
        }

        return false;
    }

    private function extrairCaminhoFotoExistente(string $valor): ?string
    {
        if (preg_match('~(?:^|/storage/)(vistorias/fotos/[^\s?#]+)$~', $valor, $matches)) {
            return $matches[1];
        }

        return null;
    }

    private function aplicarCaminhosNoCampo(
        array $fotosAtuais,
        string $campo,
        array $novosCaminhos,
        bool $comoArray,
        bool $substituirExistentes,
        bool $append
    ): array {
        $caminhosAntigos = $this->normalizePaths($fotosAtuais[$campo] ?? null);

        if ($append) {
            $combinados = array_values(array_unique(array_merge($caminhosAntigos, $novosCaminhos)));
            if (!empty($combinados)) {
                $fotosAtuais[$campo] = count($combinados) === 1 && !$comoArray && empty($caminhosAntigos)
                    ? $combinados[0]
                    : $combinados;
            }
            return $fotosAtuais;
        }

        if ($substituirExistentes) {
            $removidos = array_diff($caminhosAntigos, $novosCaminhos);
            $this->deleteStoredPaths($removidos);
        }

        if (empty($novosCaminhos)) {
            unset($fotosAtuais[$campo]);
        } elseif ($comoArray) {
            $fotosAtuais[$campo] = array_values($novosCaminhos);
        } else {
            $fotosAtuais[$campo] = $novosCaminhos[0];
        }

        return $fotosAtuais;
    }

    private function normalizePaths(mixed $value): array
    {
        if (is_string($value) && $value !== '') {
            return [$value];
        }
        if (is_array($value)) {
            return array_values(array_filter($value, fn ($p) => is_string($p) && $p !== ''));
        }

        return [];
    }

    private function deleteStoredPaths(mixed $value): void
    {
        foreach ($this->normalizePaths($value) as $path) {
            if (Storage::disk('public')->exists($path)) {
                Storage::disk('public')->delete($path);
            }
        }
    }

    private function storeUploadedFile(UploadedFile $file, string $prefix, int $formularioId): string
    {
        $ext = $file->getClientOriginalExtension() ?: 'jpg';
        $safePrefix = preg_replace('/[^a-zA-Z0-9_-]/', '_', $prefix);
        $filename = "vistoria_{$formularioId}_{$safePrefix}_" . time() . '_' . Str::random(6) . ".{$ext}";

        return $file->storeAs('vistorias/fotos', $filename, 'public');
    }

    private function saveBase64Image(string $base64Data, string $prefix, int $formularioId): ?string
    {
        if (!preg_match('/^data:image\/(\w+);base64,/', $base64Data, $type)) {
            return null;
        }

        $data = substr($base64Data, strpos($base64Data, ',') + 1);
        $ext = strtolower($type[1]);
        if ($ext === 'jpeg') {
            $ext = 'jpg';
        }

        $decoded = base64_decode($data);
        if ($decoded === false) {
            return null;
        }

        $safePrefix = preg_replace('/[^a-zA-Z0-9_-]/', '_', $prefix);
        $filename = "vistoria_{$formularioId}_{$safePrefix}_" . time() . '_' . Str::random(6) . ".{$ext}";
        Storage::disk('public')->put($filename, $decoded);

        return $filename;
    }
}
