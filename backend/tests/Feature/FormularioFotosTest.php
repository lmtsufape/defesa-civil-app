<?php

namespace Tests\Feature;

use App\Models\Formulario;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FormularioFotosTest extends TestCase
{
    private const BASE64_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    protected function setUp(): void
    {
        parent::setUp();

        Schema::dropIfExists('formularios');
        Schema::dropIfExists('users');

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->rememberToken();
            $table->timestamps();
        });

        Schema::create('formularios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable();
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
            $table->timestamps();
        });
    }

    private function dadosBasicos(): array
    {
        return [
            'localidade' => 'Centro',
            'titular'    => 'Maria da Silva',
            'endereco'   => 'Rua Principal',
        ];
    }

    public function test_store_aceita_multiplas_fotos_base64_e_foto_unica_retrocompativel(): void
    {
        Storage::fake('public');
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/formularios', array_merge($this->dadosBasicos(), [
            'imagemLocalizacao' => [self::BASE64_PNG, self::BASE64_PNG],
            'imagemPiso'        => self::BASE64_PNG,
        ]));

        $response->assertStatus(201);

        $formulario = Formulario::firstOrFail();
        $this->assertIsArray($formulario->fotos['imagemLocalizacao']);
        $this->assertCount(2, $formulario->fotos['imagemLocalizacao']);
        $this->assertIsString($formulario->fotos['imagemPiso']);

        foreach ($formulario->fotos['imagemLocalizacao'] as $path) {
            Storage::disk('public')->assertExists($path);
        }
        Storage::disk('public')->assertExists($formulario->fotos['imagemPiso']);

        $urls = $response->json('formulario.fotos_urls');
        $this->assertIsArray($urls['imagemLocalizacao']);
        $this->assertCount(2, $urls['imagemLocalizacao']);
        $this->assertIsString($urls['imagemPiso']);
    }

    public function test_store_aceita_multiplos_arquivos_multipart_no_mesmo_campo(): void
    {
        Storage::fake('public');
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $response = $this->post('/api/formularios', array_merge($this->dadosBasicos(), [
            'imagemEstrutura' => [
                UploadedFile::fake()->create('foto1.jpg', 10, 'image/jpeg'),
                UploadedFile::fake()->create('foto2.jpg', 10, 'image/jpeg'),
            ],
        ]));

        $response->assertStatus(201);

        $formulario = Formulario::firstOrFail();
        $this->assertCount(2, $formulario->fotos['imagemEstrutura']);
        foreach ($formulario->fotos['imagemEstrutura'] as $path) {
            Storage::disk('public')->assertExists($path);
        }
    }

    public function test_update_mantem_foto_existente_adiciona_nova_e_remove_descartada(): void
    {
        Storage::fake('public');
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        Storage::disk('public')->put('vistorias/fotos/manter.png', 'old1');
        Storage::disk('public')->put('vistorias/fotos/descartar.png', 'old2');

        $formulario = Formulario::create(array_merge($this->dadosBasicos(), [
            'user_id' => $user->id,
            'fotos'   => [
                'imagemLocalizacao' => [
                    'vistorias/fotos/manter.png',
                    'vistorias/fotos/descartar.png',
                ],
                'imagemPiso' => 'vistorias/fotos/manter.png',
            ],
        ]));

        $response = $this->putJson("/api/formularios/{$formulario->id}", [
            'imagemLocalizacao' => [
                'http://localhost/storage/vistorias/fotos/manter.png',
                self::BASE64_PNG,
            ],
        ]);

        $response->assertStatus(200);

        $atualizado = $formulario->fresh();
        $this->assertCount(2, $atualizado->fotos['imagemLocalizacao']);
        $this->assertSame('vistorias/fotos/manter.png', $atualizado->fotos['imagemLocalizacao'][0]);
        $this->assertSame('vistorias/fotos/manter.png', $atualizado->fotos['imagemPiso']);

        Storage::disk('public')->assertExists('vistorias/fotos/manter.png');
        Storage::disk('public')->assertExists($atualizado->fotos['imagemLocalizacao'][1]);
        Storage::disk('public')->assertMissing('vistorias/fotos/descartar.png');
    }

    public function test_upload_fotos_com_append_e_delete_por_indice_e_destroy(): void
    {
        Storage::fake('public');
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $formulario = Formulario::create(array_merge($this->dadosBasicos(), [
            'user_id' => $user->id,
            'fotos'   => [],
        ]));

        $this->postJson("/api/formularios/{$formulario->id}/fotos", [
            'append' => true,
            'fotos'  => [
                'imagemVedacao' => [self::BASE64_PNG],
            ],
        ])->assertStatus(200);

        $resAppend = $this->postJson("/api/formularios/{$formulario->id}/fotos", [
            'append' => true,
            'fotos'  => [
                'imagemVedacao' => [self::BASE64_PNG],
            ],
        ])->assertStatus(200);

        $this->assertSame(2, $resAppend->json('total'));
        $caminhos = $formulario->fresh()->fotos['imagemVedacao'];
        $this->assertCount(2, $caminhos);

        $this->deleteJson("/api/formularios/{$formulario->id}/fotos/imagemVedacao?index=0")
            ->assertStatus(200);

        Storage::disk('public')->assertMissing($caminhos[0]);
        Storage::disk('public')->assertExists($caminhos[1]);
        $this->assertCount(1, $formulario->fresh()->fotos['imagemVedacao']);

        $this->deleteJson("/api/formularios/{$formulario->id}")
            ->assertStatus(200);

        Storage::disk('public')->assertMissing($caminhos[1]);
    }
}
