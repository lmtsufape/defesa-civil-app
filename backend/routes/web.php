<?php

use App\Http\Controllers\ValidacaoPublicaController;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

Route::get('/', function () {
    return view('welcome');
});

// Aberta pelo QR code do PDF: conferência pública de uma vistoria assinada.
Route::get('/validar', [ValidacaoPublicaController::class, 'buscar'])
    ->middleware('throttle:60,1')
    ->name('validacao.buscar');
Route::get('/validar/{codigo}', [ValidacaoPublicaController::class, 'mostrar'])
    ->middleware('throttle:60,1')
    ->name('validacao.publica');

Route::get('/storage/{path}', function (string $path) {
    if (str_contains($path, '..')) {
        abort(403);
    }

    if (!Storage::disk('public')->exists($path)) {
        abort(404);
    }

    $content  = Storage::disk('public')->get($path);
    $mimeType = Storage::disk('public')->mimeType($path);

    return response($content, Response::HTTP_OK)
        ->header('Content-Type',                $mimeType)
        ->header('Access-Control-Allow-Origin', '*')
        ->header('Cache-Control',               'public, max-age=86400');
})->where('path', '.+');
