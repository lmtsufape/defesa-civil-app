<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cria `users`, `personal_access_tokens`, `formularios`, `assinaturas` e `protocolo_sequencias` direto no SQLite de teste: as migrations do
 * projeto usam SQL específico do PostgreSQL e não rodam aqui.
 */
trait CriaTabelasFormulario
{
    protected function criarTabelasFormulario(): void
    {
        Schema::dropAllTables();

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->string('perfil', 30)->default('vistoriador');
            $table->boolean('ativo')->default(true);
            $table->boolean('deve_trocar_senha')->default(false);
            $table->rememberToken();
            $table->timestamps();
        });

        Schema::create('personal_access_tokens', function (Blueprint $table) {
            $table->id();
            $table->morphs('tokenable');
            $table->text('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
        });

        Schema::create('protocolo_sequencias', function (Blueprint $table) {
            $table->unsignedSmallInteger('ano')->primary();
            $table->unsignedInteger('ultimo')->default(0);
        });

        Schema::create('formularios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable();
            $table->string('status', 30)->default('rascunho')->index();
            $table->uuid('chave_envio')->nullable();
            $table->string('protocolo', 20)->nullable()->unique();
            $table->string('localidade');
            $table->string('setor')->nullable();
            $table->string('titular');
            $table->string('endereco');
            $table->string('numero')->nullable();
            $table->json('localizacao')->nullable();
            $table->json('causas_problemas')->nullable();
            $table->integer('num_pavimentos')->nullable();
            $table->decimal('area_aproximada', 10, 2)->nullable();
            $table->integer('num_comodos')->nullable();
            $table->integer('num_dormitorios')->nullable();
            $table->integer('tempo_construcao_anos')->nullable();
            $table->json('piso')->nullable();
            $table->json('piso_especificacao')->nullable();
            $table->json('situacao_piso')->nullable();
            $table->json('estrutura')->nullable();
            $table->json('estrutura_especificacao')->nullable();
            $table->json('vedacao')->nullable();
            $table->json('vedacao_especificacao')->nullable();
            $table->json('situacao_parede')->nullable();
            $table->json('revestimento_externo')->nullable();
            $table->json('revestimento_externo_especificacao')->nullable();
            $table->json('percentual_revestimento_externo')->nullable();
            $table->json('percentual_revestimento_interno')->nullable();
            $table->json('revestimento_interno')->nullable();
            $table->json('revestimento_interno_especificacao')->nullable();
            $table->json('cobertura')->nullable();
            $table->json('cobertura_especificacao')->nullable();
            $table->json('conservacao_cobertura')->nullable();
            $table->json('conservacao_edificacao')->nullable();
            $table->json('instalacao_eletrica')->nullable();
            $table->json('sanitario')->nullable();
            $table->json('sanitario_especificacao')->nullable();
            $table->json('destino_esgoto_primario')->nullable();
            $table->json('destino_esgoto_primario_especificacao')->nullable();
            $table->json('destino_aguas_servidas')->nullable();
            $table->json('destino_aguas_servidas_especificacao')->nullable();
            $table->json('destino_lixo')->nullable();
            $table->json('destino_lixo_especificacao')->nullable();
            $table->json('intervencao_parede')->nullable();
            $table->json('intervencao_coberta')->nullable();
            $table->json('indicacao_atuacao')->nullable();
            $table->json('indicacao_demolicao')->nullable();
            $table->json('intervencao_piso')->nullable();
            $table->text('observacoes')->nullable();
            $table->json('motivo_remocao')->nullable();
            $table->json('motivo_remocao_especificacao')->nullable();
            $table->json('encaminhamentos')->nullable();
            $table->json('grau_risco')->nullable();
            $table->string('analista_tecnico')->nullable();
            $table->string('chefia_gerente')->nullable();
            $table->date('data_conclusao')->nullable();
            $table->timestamp('preenchido_em')->nullable();
            $table->string('pdf_path')->nullable();
            $table->json('fotos')->nullable();
            $table->string('codigo_verificador', 32)->nullable()->unique();
            $table->string('hash_documento', 64)->nullable();
            $table->timestamp('assinado_em')->nullable();
            $table->foreignId('formulario_origem_id')->nullable()->constrained('formularios')->nullOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'chave_envio']);
        });

        Schema::create('assinaturas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('formulario_id')->constrained('formularios')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('papel', 30);
            $table->string('nome_assinante');
            $table->string('matricula', 50)->nullable();
            $table->string('cargo', 100)->nullable();
            $table->string('hash_documento', 64);
            $table->timestamp('assinado_em');
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('dispositivo')->nullable();
            $table->timestamps();
            $table->unique(['formulario_id', 'papel']);
        });
    }
}
