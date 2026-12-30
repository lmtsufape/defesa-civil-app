<?php

namespace Tests\Feature;

use App\Models\Assinatura;
use App\Models\Formulario;
use App\Models\User;
use App\Services\AutenticidadeService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AutenticidadeAssinaturaTest extends TestCase
{
    use CriaTabelasFormulario;

    private const BASE64_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    private const BASE64_PDF = 'JVBERi0xLjAKMSAwIG9iago8PC9UeXBlL0NhdGFsb2c+PgplbmRvYmoKdHJhaWxlcgo8PC9Sb290IDEgMCBSPj4KJSVFT0Y=';

    protected function setUp(): void
    {
        parent::setUp();

        $this->criarTabelasFormulario();
    }

    private function criarUsuario(string $name, string $email, string $password = 'segredo123'): User
    {
        return User::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make($password),
        ]);
    }

    /** Quem homologa (papel chefia) é o administrador. */
    private function criarAdministrador(string $name, string $email, string $password): User
    {
        $admin = $this->criarUsuario($name, $email, $password);
        $admin->forceFill(['perfil' => User::PERFIL_ADMINISTRADOR])->save();
        return $admin;
    }

    private function criarFormulario(User $user, array $overrides = []): Formulario
    {
        return Formulario::create(array_merge([
            'user_id' => $user->id,
            'status' => Formulario::STATUS_RASCUNHO,
            'localidade' => 'Alto do Magano',
            'setor' => 'Setor 03',
            'titular' => 'Maria das Dores Silva',
            'endereco' => 'Rua da Esperança',
            'numero' => '45',
            'area_aproximada' => 65.5,
            'localizacao' => ['encosta'],
            'grau_risco' => ['R3 Alto'],
            'encaminhamentos' => ['Monitoramento'],
            'observacoes' => 'Trinca diagonal na parede dos fundos.',
            'analista_tecnico' => $user->name,
        ], $overrides));
    }

    public function test_rotas_de_assinatura_exigem_autenticacao(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
        ])->assertUnauthorized();

        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertUnauthorized();

        $this->postJson("/api/formularios/{$formulario->id}/retificar")
            ->assertUnauthorized();
    }

    public function test_validacao_de_campos_na_assinatura(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);

        Sanctum::actingAs($analista);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'senha-errada',
        ])->assertUnprocessable();

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'papel' => 'administrador',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['papel']);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'latitude' => -8.89,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['longitude']);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'longitude' => -36.49,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['latitude']);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'latitude' => -95.0,
            'longitude' => 200.0,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['latitude', 'longitude']);

        $this->postJson('/api/formularios/999999/assinar', [
            'password' => 'segredo123',
        ])->assertNotFound();

        $this->assertDatabaseCount('assinaturas', 0);
        $this->assertNull($formulario->fresh()->codigo_verificador);
    }

    public function test_analista_assina_vistoria_com_sucesso_trilha_auditoria_e_trava_edicoes(): void
    {
        config(['app.frontend_url' => null]);

        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);

        Sanctum::actingAs($analista);

        $response = $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'nome_assinante' => '   ',
            'cargo' => '',
            'matricula' => 'MAT-1020',
            'latitude' => -8.890278,
            'longitude' => -36.492778,
            'dispositivo' => 'Android Pixel 8',
        ]);

        $response->assertCreated()
            ->assertJsonPath('autenticidade.status', 'assinado')
            ->assertJsonPath('assinatura.papel', Assinatura::PAPEL_ANALISTA)
            ->assertJsonPath('assinatura.nome_assinante', 'Paulo Agente')
            ->assertJsonPath('assinatura.cargo', 'Analista Técnico')
            ->assertJsonPath('assinatura.matricula', 'MAT-1020')
            ->assertJsonPath('assinatura.dispositivo', 'Android Pixel 8');

        $codigo = $response->json('autenticidade.codigo_verificador');
        $hash = $response->json('autenticidade.hash_documento');

        $this->assertMatchesRegularExpression('/^DC-\d{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/', $codigo);
        $this->assertSame(64, strlen($hash));
        // O QR code do PDF abre a página pública, não o JSON da API.
        $this->assertStringEndsWith("/validar/{$codigo}", $response->json('autenticidade.validacao_url'));
        $this->assertStringNotContainsString('/api/', $response->json('autenticidade.validacao_url'));

        $this->putJson("/api/formularios/{$formulario->id}", [
            'grau_risco' => ['R1 Baixo'],
        ])->assertForbidden();

        $this->patchJson("/api/formularios/{$formulario->id}", [
            'observacoes' => 'Tentativa de edição parcial',
        ])->assertForbidden();

        // O 403 não basta: nada pode ter sido gravado antes da recusa.
        $lacrado = $formulario->fresh();
        $this->assertSame(['R3 Alto'], $lacrado->grau_risco);
        $this->assertSame('Trinca diagonal na parede dos fundos.', $lacrado->observacoes);
        $this->assertTrue(app(AutenticidadeService::class)->verificarIntegridade($lacrado));

        $this->deleteJson("/api/formularios/{$formulario->id}")->assertForbidden();
        $this->postJson("/api/formularios/{$formulario->id}/fotos", [])->assertForbidden();
        $this->deleteJson("/api/formularios/{$formulario->id}/fotos/imagemPiso")->assertForbidden();
        $this->deleteJson("/api/formularios/{$formulario->id}/pdf")->assertForbidden();
    }

    public function test_impede_mass_assignment_de_campos_de_autenticidade_no_store_e_update(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        Sanctum::actingAs($analista);

        $createRes = $this->postJson('/api/formularios', [
            'localidade' => 'Centro',
            'titular' => 'Carlos Eduardo',
            'endereco' => 'Rua Nova',
            'status' => 'homologado',
            'codigo_verificador' => 'DC-2026-FAKE-1234',
            'hash_documento' => str_repeat('a', 64),
            'assinado_em' => '2026-12-01T10:00:00Z',
        ])->assertCreated();

        $id = $createRes->json('formulario.id');
        $criado = Formulario::findOrFail($id);

        $this->assertSame(Formulario::STATUS_RASCUNHO, $criado->status);
        $this->assertNull($criado->codigo_verificador);
        $this->assertNull($criado->hash_documento);
        $this->assertNull($criado->assinado_em);

        $this->putJson("/api/formularios/{$id}", [
            'observacoes' => 'Editado como rascunho',
            'status' => 'assinado',
            'codigo_verificador' => 'DC-2026-FAKE-9999',
            'hash_documento' => str_repeat('b', 64),
        ])->assertOk();

        $atualizado = $criado->fresh();
        $this->assertSame(Formulario::STATUS_RASCUNHO, $atualizado->status);
        $this->assertNull($atualizado->codigo_verificador);
        $this->assertNull($atualizado->hash_documento);
    }

    public function test_isolamento_entre_usuarios_na_assinatura_listagem_e_retificacao(): void
    {
        $analistaA = $this->criarUsuario('Analista A', 'a@defesacivil.pe.gov.br');
        $outroUsuario = $this->criarUsuario('Usuario B', 'b@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analistaA);

        Sanctum::actingAs($outroUsuario);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'papel' => Assinatura::PAPEL_ANALISTA,
        ])->assertNotFound();

        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertNotFound();

        $this->postJson("/api/formularios/{$formulario->id}/retificar")
            ->assertNotFound();

        Sanctum::actingAs($analistaA);
        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
        ])->assertCreated();

        Sanctum::actingAs($outroUsuario);
        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertNotFound();

        $this->postJson("/api/formularios/{$formulario->id}/retificar")
            ->assertNotFound();
    }

    public function test_chefia_homologa_vistoria_acessa_assinaturas_e_impede_auto_homologacao_e_duplicidade(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $chefia1 = $this->criarAdministrador('Maria Gerente', 'chefia1@defesacivil.pe.gov.br', 'chefia123');
        $chefia2 = $this->criarAdministrador('João Coordenador', 'chefia2@defesacivil.pe.gov.br', 'chefia456');
        $formulario = $this->criarFormulario($analista);

        Sanctum::actingAs($chefia1);
        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'chefia123',
            'papel' => Assinatura::PAPEL_CHEFIA,
        ])->assertUnprocessable();

        Sanctum::actingAs($analista);
        $assinaturaAnalista = $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'papel' => Assinatura::PAPEL_ANALISTA,
            'matricula' => 'MAT-1020',
        ])->assertCreated();

        $hashOriginal = $assinaturaAnalista->json('autenticidade.hash_documento');

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'papel' => Assinatura::PAPEL_ANALISTA,
        ])->assertStatus(409);

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'papel' => Assinatura::PAPEL_CHEFIA,
        ])->assertForbidden();

        Sanctum::actingAs($chefia1);
        $homologacao = $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'chefia123',
            'papel' => Assinatura::PAPEL_CHEFIA,
            'matricula' => 'MAT-9999',
        ])->assertCreated();

        $homologacao->assertJsonPath('autenticidade.status', 'homologado')
            ->assertJsonPath('autenticidade.hash_documento', $hashOriginal);

        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertOk()
            ->assertJsonPath('status', 'homologado')
            ->assertJsonPath('integro', true)
            ->assertJsonCount(2, 'assinaturas');

        Sanctum::actingAs($chefia2);
        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'chefia456',
            'papel' => Assinatura::PAPEL_CHEFIA,
        ])->assertStatus(409);

        // Outro vistoriador não vê a vistoria do colega.
        Sanctum::actingAs($this->criarUsuario('Outro Agente', 'outro@defesacivil.pe.gov.br'));
        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertNotFound();

        $codigo = $homologacao->json('autenticidade.codigo_verificador');
        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('valido', true)
            ->assertJsonPath('integro', true)
            ->assertJsonPath('status', 'homologado')
            ->assertJsonCount(2, 'assinaturas');
    }

    public function test_upload_e_download_de_pdf_apos_assinatura_nao_quebra_hash(): void
    {
        Storage::fake('public');

        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);

        Sanctum::actingAs($analista);
        $res = $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
        ])->assertCreated();

        $codigo = $res->json('autenticidade.codigo_verificador');

        $upload1 = $this->postJson("/api/formularios/{$formulario->id}/pdf", [
            'pdf_base64' => self::BASE64_PDF,
        ])->assertOk();

        $pdfPath1 = $upload1->json('pdf_path');
        Storage::disk('public')->assertExists($pdfPath1);

        $this->get("/api/formularios/{$formulario->id}/pdf")->assertOk();

        $upload2 = $this->post("/api/formularios/{$formulario->id}/pdf", [
            'pdf' => UploadedFile::fake()->create('vistoria_final.pdf', 10, 'application/pdf'),
        ])->assertOk();

        Storage::disk('public')->assertMissing($pdfPath1);
        Storage::disk('public')->assertExists($upload2->json('pdf_path'));

        $this->deleteJson("/api/formularios/{$formulario->id}/pdf")->assertForbidden();

        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('valido', true)
            ->assertJsonPath('integro', true);
    }

    public function test_detecta_adulteracao_em_campos_fotos_e_tabela_assinaturas_e_bloqueia_homologacao(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $chefia = $this->criarAdministrador('Maria Gerente', 'chefia@defesacivil.pe.gov.br', 'chefia123');
        $formulario = $this->criarFormulario($analista, [
            'fotos' => ['imagemPiso' => 'vistorias/fotos/piso.jpg'],
        ]);

        Sanctum::actingAs($analista);
        $res = $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
        ])->assertCreated();

        $codigo = $res->json('autenticidade.codigo_verificador');
        $hashOriginal = $res->json('autenticidade.hash_documento');

        DB::table('formularios')
            ->where('id', $formulario->id)
            ->update(['grau_risco' => json_encode(['R1 Baixo'])]);

        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('integro', false)
            ->assertJsonPath('valido', false);

        Sanctum::actingAs($chefia);
        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'chefia123',
            'papel' => Assinatura::PAPEL_CHEFIA,
        ])->assertStatus(409);

        DB::table('formularios')
            ->where('id', $formulario->id)
            ->update(['grau_risco' => json_encode(['R3 Alto'])]);

        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('integro', true)
            ->assertJsonPath('valido', true);

        DB::table('formularios')
            ->where('id', $formulario->id)
            ->update(['fotos' => json_encode(['imagemPiso' => 'vistorias/fotos/falsa.jpg'])]);

        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('integro', false)
            ->assertJsonPath('valido', false);

        DB::table('formularios')
            ->where('id', $formulario->id)
            ->update(['fotos' => json_encode(['imagemPiso' => 'vistorias/fotos/piso.jpg'])]);

        DB::table('assinaturas')
            ->where('formulario_id', $formulario->id)
            ->update(['hash_documento' => str_repeat('0', 64)]);

        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('integro', false)
            ->assertJsonPath('valido', false);

        DB::table('assinaturas')
            ->where('formulario_id', $formulario->id)
            ->update(['hash_documento' => $hashOriginal]);

        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('integro', true)
            ->assertJsonPath('valido', true);

        DB::table('assinaturas')->where('formulario_id', $formulario->id)->delete();

        $this->getJson("/api/validar/{$codigo}")
            ->assertOk()
            ->assertJsonPath('valido', false);
    }

    public function test_consulta_publica_aceita_minusculas_mascara_lgpd_e_nao_vaza_dados_internos(): void
    {
        config(['app.frontend_url' => 'https://app.defesacivil.garanhuns.pe.gov.br']);

        $service = app(AutenticidadeService::class);
        $this->assertSame('Jo***', $service->mascararTitular('João'));
        $this->assertSame('José Á*** Ó***', $service->mascararTitular('José Álvares Óscar'));
        $this->assertSame('Maria d*** S***', $service->mascararTitular('  Maria   da   Silva  '));
        $this->assertSame('Não informado', $service->mascararTitular(null));
        $this->assertSame('Não informado', $service->mascararTitular('   '));

        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);

        Sanctum::actingAs($analista);
        $res = $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
            'matricula' => 'MAT-1020',
            'dispositivo' => 'Samsung S24',
        ])->assertCreated();

        $codigo = $res->json('autenticidade.codigo_verificador');
        $this->assertSame(
            "https://app.defesacivil.garanhuns.pe.gov.br/validar/{$codigo}",
            $res->json('autenticidade.validacao_url')
        );

        $publicRes = $this->getJson('/api/validar/' . strtolower($codigo))
            ->assertOk()
            ->assertJsonPath('valido', true)
            ->assertJsonPath('vistoria.titular_mascarado', 'Maria d*** D*** S***');

        $payload = $publicRes->json();
        $this->assertArrayNotHasKey('endereco', $payload['vistoria']);
        $this->assertArrayNotHasKey('numero', $payload['vistoria']);
        $this->assertArrayNotHasKey('ip_address', $payload['assinaturas'][0]);
        $this->assertArrayNotHasKey('dispositivo', $payload['assinaturas'][0]);
        $this->assertArrayNotHasKey('user_id', $payload['assinaturas'][0]);

        $this->getJson('/api/validar/DC-2026-XXXX-YYYY')
            ->assertNotFound()
            ->assertJsonPath('valido', false);
    }

    public function test_retificacao_clona_fotos_fisicamente_e_preserva_evidencias_do_original_assinado(): void
    {
        Storage::fake('public');

        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        Sanctum::actingAs($analista);

        $create = $this->postJson('/api/formularios', [
            'localidade' => 'Alto do Magano',
            'titular' => 'Maria das Dores Silva',
            'endereco' => 'Rua da Esperança',
            'imagemLocalizacao' => [self::BASE64_PNG, self::BASE64_PNG],
            'imagemPiso' => self::BASE64_PNG,
        ])->assertCreated();

        $origemId = $create->json('formulario.id');

        $this->postJson("/api/formularios/{$origemId}/retificar")->assertUnprocessable();

        $sign = $this->postJson("/api/formularios/{$origemId}/assinar", [
            'password' => 'segredo123',
        ])->assertCreated();

        $codigoOrigem = $sign->json('autenticidade.codigo_verificador');
        $fotosOrigem = Formulario::findOrFail($origemId)->fotos;

        $ret = $this->postJson("/api/formularios/{$origemId}/retificar")
            ->assertCreated()
            ->assertJsonPath('formulario.status', 'rascunho')
            ->assertJsonPath('formulario.formulario_origem_id', $origemId)
            ->assertJsonPath('formulario.codigo_verificador', null);

        $retId = $ret->json('formulario.id');
        $fotosRet = Formulario::findOrFail($retId)->fotos;

        $this->assertNotSame($fotosOrigem['imagemPiso'], $fotosRet['imagemPiso']);
        $this->assertNotSame($fotosOrigem['imagemLocalizacao'][0], $fotosRet['imagemLocalizacao'][0]);
        $this->assertNotSame($fotosOrigem['imagemLocalizacao'][1], $fotosRet['imagemLocalizacao'][1]);

        $this->deleteJson("/api/formularios/{$retId}/fotos/imagemLocalizacao?index=0")->assertOk();
        $this->deleteJson("/api/formularios/{$retId}")->assertOk();

        Storage::disk('public')->assertExists($fotosOrigem['imagemPiso']);
        Storage::disk('public')->assertExists($fotosOrigem['imagemLocalizacao'][0]);
        Storage::disk('public')->assertExists($fotosOrigem['imagemLocalizacao'][1]);
        Storage::disk('public')->assertMissing($fotosRet['imagemPiso']);

        $this->getJson("/api/validar/{$codigoOrigem}")
            ->assertOk()
            ->assertJsonPath('valido', true)
            ->assertJsonPath('integro', true);
    }

    public function test_retificacao_assinada_gera_novo_codigo_e_coexiste_com_original(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $chefia = $this->criarAdministrador('Maria Gerente', 'chefia@defesacivil.pe.gov.br', 'chefia123');
        $formulario = $this->criarFormulario($analista);

        Sanctum::actingAs($analista);
        $sign1 = $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
        ])->assertCreated();

        $codigo1 = $sign1->json('autenticidade.codigo_verificador');
        $hash1 = $sign1->json('autenticidade.hash_documento');

        $ret = $this->postJson("/api/formularios/{$formulario->id}/retificar")->assertCreated();
        $retId = $ret->json('formulario.id');

        $this->putJson("/api/formularios/{$retId}", [
            'grau_risco' => ['R4 Muito Alto'],
            'observacoes' => 'Agravamento confirmado na retificação.',
        ])->assertOk();

        $sign2 = $this->postJson("/api/formularios/{$retId}/assinar", [
            'password' => 'segredo123',
        ])->assertCreated();

        $codigo2 = $sign2->json('autenticidade.codigo_verificador');
        $hash2 = $sign2->json('autenticidade.hash_documento');

        $this->assertNotSame($codigo1, $codigo2);
        $this->assertNotSame($hash1, $hash2);

        Sanctum::actingAs($chefia);
        $this->postJson("/api/formularios/{$retId}/assinar", [
            'password' => 'chefia123',
            'papel' => Assinatura::PAPEL_CHEFIA,
        ])->assertCreated();

        $this->getJson("/api/validar/{$codigo1}")
            ->assertOk()
            ->assertJsonPath('valido', true)
            ->assertJsonPath('vistoria.grau_risco', ['R3 Alto'])
            ->assertJsonPath('vistoria.formulario_origem_id', null);

        $this->getJson("/api/validar/{$codigo2}")
            ->assertOk()
            ->assertJsonPath('valido', true)
            ->assertJsonPath('status', 'homologado')
            ->assertJsonPath('vistoria.grau_risco', ['R4 Muito Alto'])
            ->assertJsonPath('vistoria.formulario_origem_id', $formulario->id)
            ->assertJsonCount(2, 'assinaturas');
    }

    public function test_listagem_de_assinaturas_em_rascunho_assinado_e_homologado(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $chefia = $this->criarAdministrador('Maria Gerente', 'chefia@defesacivil.pe.gov.br', 'chefia123');
        $formulario = $this->criarFormulario($analista);

        Sanctum::actingAs($analista);
        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertOk()
            ->assertJsonPath('status', 'rascunho')
            ->assertJsonPath('esta_assinado', false)
            ->assertJsonPath('integro', null)
            ->assertJsonPath('codigo_verificador', null)
            ->assertJsonCount(0, 'assinaturas');

        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'segredo123',
        ])->assertCreated();

        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertOk()
            ->assertJsonPath('status', 'assinado')
            ->assertJsonPath('esta_assinado', true)
            ->assertJsonPath('integro', true)
            ->assertJsonCount(1, 'assinaturas');

        Sanctum::actingAs($chefia);
        $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'chefia123',
            'papel' => Assinatura::PAPEL_CHEFIA,
        ])->assertCreated();

        Sanctum::actingAs($analista);
        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")
            ->assertOk()
            ->assertJsonPath('status', 'homologado')
            ->assertJsonPath('esta_assinado', true)
            ->assertJsonPath('integro', true)
            ->assertJsonCount(2, 'assinaturas');
    }

    private function assinarComo(User $user, Formulario $formulario, string $senha = 'segredo123'): string
    {
        Sanctum::actingAs($user);

        return $this->postJson("/api/formularios/{$formulario->id}/assinar", ['password' => $senha])
            ->assertCreated()
            ->json('autenticidade.codigo_verificador');
    }

    public function test_pagina_publica_mostra_documento_valido_sem_dados_pessoais(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);
        $codigo = $this->assinarComo($analista, $formulario);

        $this->get('/validar/' . strtolower($codigo))
            ->assertOk()
            ->assertSee('Documento válido')
            ->assertSee($codigo)
            ->assertSee('Maria d*** D*** S***', false)
            ->assertSee('Paulo Agente')
            ->assertSee('noindex', false)
            ->assertDontSee('Maria das Dores Silva')
            ->assertDontSee('Rua da Esperança');
    }

    public function test_pagina_publica_de_codigo_inexistente_responde_404(): void
    {
        $this->get('/validar/DC-2026-XXXX-YYYY')
            ->assertNotFound()
            ->assertSee('Código não encontrado');
    }

    public function test_pagina_publica_avisa_quando_os_dados_foram_alterados_depois_da_assinatura(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);
        $codigo = $this->assinarComo($analista, $formulario);

        DB::table('formularios')->where('id', $formulario->id)->update(['grau_risco' => json_encode(['R1 Baixo'])]);

        $this->get("/validar/{$codigo}")
            ->assertOk()
            ->assertSee('Documento não confere')
            ->assertDontSee('Documento válido');
    }

    public function test_pagina_publica_do_original_aponta_para_a_retificacao_assinada(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $formulario = $this->criarFormulario($analista);
        $codigoOriginal = $this->assinarComo($analista, $formulario);

        $retificacao = Formulario::findOrFail(
            $this->postJson("/api/formularios/{$formulario->id}/retificar")->assertCreated()->json('formulario.id')
        );

        // Retificação ainda em rascunho: o original continua sendo o documento vigente.
        $this->get("/validar/{$codigoOriginal}")->assertDontSee('substituído por uma retificação');

        $codigoRetificacao = $this->assinarComo($analista, $retificacao);

        $this->get("/validar/{$codigoOriginal}")
            ->assertSee('substituído por uma retificação')
            ->assertSee($codigoRetificacao);
        $this->get("/validar/{$codigoRetificacao}")
            ->assertSee('é uma retificação')
            ->assertSee($codigoOriginal);
    }

    public function test_link_antigo_da_api_aberto_no_navegador_leva_para_a_pagina(): void
    {
        $analista = $this->criarUsuario('Paulo Agente', 'paulo@defesacivil.pe.gov.br');
        $codigo = $this->assinarComo($analista, $this->criarFormulario($analista));
        $navegador = ['Accept' => 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'];

        $this->get('/api/validar/' . strtolower($codigo), $navegador)
            ->assertRedirect("/validar/{$codigo}");

        // Sistemas (e o curl, que manda */*) continuam recebendo o JSON.
        $this->getJson("/api/validar/{$codigo}")->assertOk()->assertJsonPath('valido', true);
        $this->get("/api/validar/{$codigo}", ['Accept' => '*/*'])->assertOk()->assertJsonPath('valido', true);
    }

    public function test_pagina_de_busca_leva_ao_codigo_digitado(): void
    {
        $this->get('/validar')
            ->assertOk()
            ->assertSee('Conferir uma vistoria');

        // Digitado do papel: minúsculas e espaços não atrapalham.
        $this->get('/validar?codigo=' . urlencode(' dc-2026-k7qp-3mzx '))
            ->assertRedirect('/validar/DC-2026-K7QP-3MZX');
    }
}
