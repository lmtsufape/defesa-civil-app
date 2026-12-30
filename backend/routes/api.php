<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AssinaturaController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\FormularioController;
use App\Http\Controllers\Api\UsuarioController;

// Não há cadastro público: as contas são criadas pelo administrador.
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

Route::get('/validar/{codigo}', [AssinaturaController::class, 'validarApi']);

Route::middleware('auth:sanctum')->group(function () {

    // Liberadas mesmo com a troca de senha pendente: é por elas que o app
    // mostra quem está logado e troca a senha temporária.
    Route::get('/user', function (Request $request) {
        return $request->user();
    });
    Route::post('/logout',      [AuthController::class, 'logout']);
    Route::put('/perfil/senha', [AuthController::class, 'trocarSenha']);

    Route::middleware('senha.trocada')->group(function () {

        Route::post('/formularios',                      [FormularioController::class, 'store']);
        Route::get('/formularios',                       [FormularioController::class, 'index']);
        Route::get('/formularios/{id}',                  [FormularioController::class, 'show']);
        Route::put('/formularios/{id}',                  [FormularioController::class, 'update']);
        Route::patch('/formularios/{id}',                [FormularioController::class, 'update']);
        Route::delete('/formularios/{id}',               [FormularioController::class, 'destroy']);

        Route::get('/homologacoes/pendentes',            [AssinaturaController::class, 'pendentesDeHomologacao'])
            ->middleware('can:homologar-vistorias');
        Route::post('/formularios/{id}/assinar',         [AssinaturaController::class, 'assinar']);
        Route::get('/formularios/{id}/assinaturas',      [AssinaturaController::class, 'listarAssinaturas']);
        Route::post('/formularios/{id}/retificar',       [AssinaturaController::class, 'retificar']);

        Route::post('/formularios/{id}/pdf',             [FormularioController::class, 'uploadPdf']);
        Route::get('/formularios/{id}/pdf',              [FormularioController::class, 'downloadPdf']);
        Route::delete('/formularios/{id}/pdf',           [FormularioController::class, 'deletePdf']);

        Route::post('/formularios/{id}/fotos',           [FormularioController::class, 'uploadFotos']);
        Route::delete('/formularios/{id}/fotos/{campo}', [FormularioController::class, 'deleteFoto']);

        Route::middleware('can:gerenciar-usuarios')->group(function () {
            Route::get('/usuarios',                               [UsuarioController::class, 'index']);
            Route::post('/usuarios',                              [UsuarioController::class, 'store']);
            Route::post('/usuarios/{usuario}/desativar',          [UsuarioController::class, 'desativar']);
            Route::post('/usuarios/{usuario}/reativar',           [UsuarioController::class, 'reativar']);
            Route::post('/usuarios/{usuario}/redefinir-senha',    [UsuarioController::class, 'redefinirSenha']);
        });
    });
});
