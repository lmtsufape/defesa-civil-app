<?php

namespace App\Services;

use App\Models\Formulario;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class FormularioPdfService
{
    public function salvarArquivo(UploadedFile $file, Formulario $formulario): string
    {
        $filename = "vistoria_{$formulario->id}_" . time() . '_' . Str::random(6) . '.pdf';
        $savedPath = $file->storeAs('vistorias/pdfs', $filename, 'public');

        $this->substituirPdfAtual($formulario, $savedPath);

        return $savedPath;
    }

    public function salvarBase64(string $base64Data, Formulario $formulario): ?string
    {
        $data = str_contains($base64Data, ',')
            ? substr($base64Data, strpos($base64Data, ',') + 1)
            : $base64Data;

        $decoded = base64_decode($data);
        if ($decoded === false) {
            return null;
        }

        $filename = "vistorias/pdfs/vistoria_{$formulario->id}_" . time() . '_' . Str::random(6) . '.pdf';
        Storage::disk('public')->put($filename, $decoded);

        $this->substituirPdfAtual($formulario, $filename);

        return $filename;
    }

    public function existe(Formulario $formulario): bool
    {
        return (bool) ($formulario->pdf_path && Storage::disk('public')->exists($formulario->pdf_path));
    }

    public function respostaDownload(Formulario $formulario)
    {
        $nomeArquivo = 'Vistoria_' . Str::slug($formulario->titular ?? 'vistoria') . "_{$formulario->id}.pdf";

        return Storage::disk('public')->response($formulario->pdf_path, $nomeArquivo);
    }

    public function remover(Formulario $formulario, bool $limparColuna = true): void
    {
        if ($formulario->pdf_path && Storage::disk('public')->exists($formulario->pdf_path)) {
            Storage::disk('public')->delete($formulario->pdf_path);
        }

        if ($limparColuna) {
            $formulario->update(['pdf_path' => null]);
        }
    }

    private function substituirPdfAtual(Formulario $formulario, string $novoCaminho): void
    {
        if (
            $formulario->pdf_path &&
            $formulario->pdf_path !== $novoCaminho &&
            Storage::disk('public')->exists($formulario->pdf_path)
        ) {
            Storage::disk('public')->delete($formulario->pdf_path);
        }

        $formulario->update(['pdf_path' => $novoCaminho]);
    }
}

