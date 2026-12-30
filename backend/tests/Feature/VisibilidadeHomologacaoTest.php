<?php

namespace Tests\Feature;

use App\Models\Assinatura;
use App\Models\Formulario;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Quem vê e quem homologa: o vistoriador vê só as próprias vistorias; o
 * administrador vê todas e é o único que homologa, nunca a própria vistoria.
 * Alterar a vistoria continua só para o dono.
 */
class VisibilidadeHomologacaoTest extends TestCase
{
    use CriaTabelasFormulario;

    private User $autor;
    private User $colega;
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarTabelasFormulario();

        $this->autor = User::factory()->create(['name' => 'Paulo Autor']);
        $this->colega = User::factory()->create(['name' => 'Rita Colega']);
        $this->admin = User::factory()->administrador()->create(['name' => 'Ana Administradora']);
    }

    private function criarFormulario(User $dono): Formulario
    {
        return Formulario::create([
            'user_id' => $dono->id,
            'status' => Formulario::STATUS_RASCUNHO,
            'localidade' => 'Centro',
            'titular' => 'Maria da Silva',
            'endereco' => 'Rua Principal',
        ]);
    }

    private function criarAssinada(User $dono): Formulario
    {
        $formulario = $this->criarFormulario($dono);
        Sanctum::actingAs($dono);
        $this->postJson("/api/formularios/{$formulario->id}/assinar", ['password' => 'password'])->assertCreated();
        return $formulario;
    }

    private function homologar(User $quem, Formulario $formulario)
    {
        Sanctum::actingAs($quem);
        return $this->postJson("/api/formularios/{$formulario->id}/assinar", [
            'password' => 'password',
            'papel' => Assinatura::PAPEL_CHEFIA,
        ]);
    }

    private function idsDaLista(string $url): array
    {
        return collect($this->getJson($url)->assertOk()->json('data'))->pluck('id')->sort()->values()->all();
    }

    public function test_vistoriador_lista_so_as_proprias_e_administrador_lista_todas_com_o_autor(): void
    {
        $doAutor = $this->criarFormulario($this->autor);
        $doColega = $this->criarFormulario($this->colega);

        Sanctum::actingAs($this->autor);
        $this->assertSame([$doAutor->id], $this->idsDaLista('/api/formularios'));

        Sanctum::actingAs($this->admin);
        $this->assertSame([$doAutor->id, $doColega->id], $this->idsDaLista('/api/formularios'));
        $this->getJson('/api/formularios')
            ->assertJsonFragment(['user' => ['id' => $this->colega->id, 'name' => 'Rita Colega']]);
    }

    public function test_vistoriador_nao_abre_a_vistoria_de_um_colega_mesmo_assinada(): void
    {
        $formulario = $this->criarAssinada($this->autor);

        Sanctum::actingAs($this->colega);
        $this->getJson("/api/formularios/{$formulario->id}")->assertNotFound();
        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")->assertNotFound();
        $this->getJson("/api/formularios/{$formulario->id}/pdf")->assertNotFound();

        Sanctum::actingAs($this->admin);
        $this->getJson("/api/formularios/{$formulario->id}")
            ->assertOk()
            ->assertJsonPath('data.user.name', 'Paulo Autor');
        $this->getJson("/api/formularios/{$formulario->id}/assinaturas")->assertOk();
    }

    public function test_vistoriador_nao_homologa_nem_ve_a_fila_de_homologacao(): void
    {
        $formulario = $this->criarAssinada($this->autor);

        $this->homologar($this->colega, $formulario)
            ->assertForbidden()
            ->assertJsonPath('message', 'Apenas o administrador pode homologar vistorias.');

        Sanctum::actingAs($this->colega);
        $this->getJson('/api/homologacoes/pendentes')
            ->assertForbidden()
            ->assertJsonPath('message', 'Apenas o administrador pode homologar vistorias.');

        $this->assertSame(Formulario::STATUS_ASSINADO, $formulario->fresh()->status);
    }

    public function test_administrador_ve_a_fila_e_homologa(): void
    {
        $assinada = $this->criarAssinada($this->autor);
        $this->criarFormulario($this->colega);

        // Só a assinada entra na fila; o rascunho do colega ainda não.
        Sanctum::actingAs($this->admin);
        $this->getJson('/api/homologacoes/pendentes')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $assinada->id)
            ->assertJsonPath('data.0.user.name', 'Paulo Autor');

        $this->homologar($this->admin, $assinada)
            ->assertCreated()
            ->assertJsonPath('autenticidade.status', Formulario::STATUS_HOMOLOGADO)
            ->assertJsonPath('formulario.user.name', 'Paulo Autor');

        $this->assertSame([], $this->idsDaLista('/api/homologacoes/pendentes'));
    }

    public function test_administrador_nao_homologa_a_propria_vistoria(): void
    {
        $formulario = $this->criarAssinada($this->admin);

        Sanctum::actingAs($this->admin);
        $this->assertSame([], $this->idsDaLista('/api/homologacoes/pendentes'));

        $this->homologar($this->admin, $formulario)
            ->assertForbidden()
            ->assertJsonPath('message', 'Você não pode homologar a sua própria vistoria.');
    }

    public function test_vistoria_retificada_sai_da_fila_e_nao_pode_ser_homologada(): void
    {
        $formulario = $this->criarAssinada($this->autor);
        $this->postJson("/api/formularios/{$formulario->id}/retificar")->assertCreated();

        Sanctum::actingAs($this->admin);
        $this->assertSame([], $this->idsDaLista('/api/homologacoes/pendentes'));

        $this->homologar($this->admin, $formulario)
            ->assertStatus(409)
            ->assertJsonPath('message', 'Esta vistoria foi retificada. Homologue a versão nova.');
    }

    public function test_administrador_ve_mas_nao_altera_a_vistoria_de_outro(): void
    {
        $formulario = $this->criarFormulario($this->autor);

        Sanctum::actingAs($this->admin);
        $this->getJson("/api/formularios/{$formulario->id}")->assertOk();
        $this->putJson("/api/formularios/{$formulario->id}", [
            'localidade' => 'Outra',
            'titular' => 'Outro',
            'endereco' => 'Outra rua',
        ])->assertNotFound();
        $this->deleteJson("/api/formularios/{$formulario->id}")->assertNotFound();
        $this->postJson("/api/formularios/{$formulario->id}/assinar", ['password' => 'password'])->assertNotFound();

        $this->assertSame('Centro', $formulario->fresh()->localidade);
    }

    public function test_fila_de_homologacao_exige_login_e_troca_de_senha(): void
    {
        $this->getJson('/api/homologacoes/pendentes')->assertUnauthorized();

        Sanctum::actingAs(User::factory()->administrador()->comSenhaTemporaria()->create());
        $this->getJson('/api/homologacoes/pendentes')
            ->assertForbidden()
            ->assertJsonPath('code', 'troca_de_senha_obrigatoria');
    }
}
