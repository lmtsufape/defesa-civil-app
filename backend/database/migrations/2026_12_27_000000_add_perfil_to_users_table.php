<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tipo de usuário e situação da conta. O app é restrito aos vistoriadores: as
 * contas são criadas pelo administrador, que também as desativa. A conta não
 * é excluída porque isso apagaria as vistorias e assinaturas dela (cascade).
 * As contas que já existem viram vistoriadores ativos.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('perfil', 30)->default('vistoriador')->after('password');
            $table->boolean('ativo')->default(true)->after('perfil');
            $table->boolean('deve_trocar_senha')->default(false)->after('ativo');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['perfil', 'ativo', 'deve_trocar_senha']);
        });
    }
};
