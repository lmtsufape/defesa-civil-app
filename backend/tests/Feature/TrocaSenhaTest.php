<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TrocaSenhaTest extends TestCase
{
    use CriaTabelasFormulario;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarTabelasFormulario();
    }

    private function trocaValida(array $extra = []): array
    {
        return array_merge([
            'senha_atual' => 'password',
            'nova_senha' => 'minhasenha123',
            'nova_senha_confirmation' => 'minhasenha123',
        ], $extra);
    }

    public function test_senha_temporaria_bloqueia_a_api_ate_ser_trocada(): void
    {
        Sanctum::actingAs(User::factory()->comSenhaTemporaria()->create());

        $this->getJson('/api/formularios')
            ->assertForbidden()
            ->assertJsonPath('code', 'troca_de_senha_obrigatoria');
        $this->postJson('/api/formularios', [])->assertForbidden();

        // O que o app precisa para trocar a senha continua liberado.
        $this->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('deve_trocar_senha', true);
    }

    public function test_administrador_com_senha_temporaria_tambem_precisa_trocar(): void
    {
        Sanctum::actingAs(User::factory()->administrador()->comSenhaTemporaria()->create());

        $this->getJson('/api/usuarios')
            ->assertForbidden()
            ->assertJsonPath('code', 'troca_de_senha_obrigatoria');
    }

    public function test_trocar_a_senha_libera_a_api_e_encerra_os_outros_aparelhos(): void
    {
        $user = User::factory()->comSenhaTemporaria()->create();
        $celular = $user->createToken('celular')->plainTextToken;
        $user->createToken('navegador');

        $this->withToken($celular)->putJson('/api/perfil/senha', $this->trocaValida())
            ->assertOk()
            ->assertJsonPath('user.deve_trocar_senha', false);

        $user->refresh();
        $this->assertTrue(Hash::check('minhasenha123', $user->password));
        $this->assertFalse($user->deve_trocar_senha);
        $this->assertSame(['celular'], $user->tokens()->pluck('name')->all());

        $this->app['auth']->forgetGuards();
        $this->withToken($celular)->getJson('/api/formularios')->assertOk();
    }

    public function test_senha_atual_errada_e_recusada(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->putJson('/api/perfil/senha', $this->trocaValida(['senha_atual' => 'errada']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.senha_atual.0', 'A senha atual está incorreta.');

        $this->assertTrue(Hash::check('password', $user->fresh()->password));
    }

    public function test_nova_senha_precisa_de_confirmacao_e_ser_diferente_da_atual(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->putJson('/api/perfil/senha', $this->trocaValida(['nova_senha_confirmation' => 'outra12345']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.nova_senha.0', 'A confirmação não confere com a nova senha.');

        $this->putJson('/api/perfil/senha', $this->trocaValida([
            'nova_senha' => 'password',
            'nova_senha_confirmation' => 'password',
        ]))
            ->assertUnprocessable()
            ->assertJsonPath('errors.nova_senha.0', 'A nova senha precisa ser diferente da atual.');
    }

    public function test_troca_de_senha_exige_login(): void
    {
        $this->putJson('/api/perfil/senha', $this->trocaValida())->assertUnauthorized();
    }
}
