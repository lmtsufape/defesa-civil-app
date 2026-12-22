<?php

namespace Tests\Feature;

use App\Models\Formulario;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FormularioFotosTest extends TestCase
{
    use CriaTabelasFormulario;

    private const BASE64_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    protected function setUp(): void
    {
        parent::setUp();
        
        $this->criarTabelasFormulario();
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
