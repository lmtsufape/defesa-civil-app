<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class GestaoUsuariosTest extends TestCase
{
    use CriaTabelasFormulario;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarTabelasFormulario();
    }

    private function entrarComoAdministrador(): User
    {
        $admin = User::factory()->administrador()->create(['name' => 'Ana Administradora']);
        Sanctum::actingAs($admin);
        return $admin;
    }

    private function dadosNovoUsuario(array $extra = []): array
    {
        return array_merge([
            'name' => 'Paulo Vistoriador',
            'email' => 'paulo@defesacivil.gov.br',
            'password' => 'temporaria123',
        ], $extra);
    }

    public function test_gestao_de_usuarios_exige_login(): void
    {
        $this->getJson('/api/usuarios')->assertUnauthorized();
        $this->postJson('/api/usuarios', $this->dadosNovoUsuario())->assertUnauthorized();
    }

    public function test_vistoriador_nao_acessa_a_gestao_de_usuarios(): void
    {
        $vistoriador = User::factory()->create();
        Sanctum::actingAs($vistoriador);

        $this->getJson('/api/usuarios')
            ->assertForbidden()
            ->assertJsonPath('message', 'Apenas o administrador pode gerenciar usuários.');
        $this->postJson('/api/usuarios', $this->dadosNovoUsuario())->assertForbidden();
        $this->postJson("/api/usuarios/{$vistoriador->id}/reativar")->assertForbidden();

        $this->assertDatabaseCount('users', 1);
    }

    public function test_administrador_lista_os_usuarios_sem_as_senhas(): void
    {
        $this->entrarComoAdministrador();
        User::factory()->create(['name' => 'Bruno']);
        User::factory()->desativado()->create(['name' => 'Carla']);

        $this->getJson('/api/usuarios')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.name', 'Ana Administradora')
            ->assertJsonPath('data.2.ativo', false)
            ->assertJsonMissingPath('data.0.password');
    }

    public function test_administrador_cadastra_vistoriador_que_troca_a_senha_no_primeiro_acesso(): void
    {
        $this->entrarComoAdministrador();

        $this->postJson('/api/usuarios', $this->dadosNovoUsuario(['email' => '  paulo@defesacivil.gov.br ']))
            ->assertCreated()
            ->assertJsonPath('usuario.perfil', User::PERFIL_VISTORIADOR)
            ->assertJsonPath('usuario.deve_trocar_senha', true)
            ->assertJsonMissingPath('usuario.password');

        $novo = User::where('email', 'paulo@defesacivil.gov.br')->firstOrFail();
        $this->assertTrue(Hash::check('temporaria123', $novo->password));
        $this->assertTrue($novo->ativo);
        $this->assertTrue($novo->deve_trocar_senha);
    }

    public function test_administrador_pode_cadastrar_outro_administrador(): void
    {
        $this->entrarComoAdministrador();

        $this->postJson('/api/usuarios', $this->dadosNovoUsuario(['perfil' => User::PERFIL_ADMINISTRADOR]))
            ->assertCreated()
            ->assertJsonPath('usuario.perfil', User::PERFIL_ADMINISTRADOR);
    }

    public function test_cadastro_recusa_dados_invalidos_com_mensagens_em_portugues(): void
    {
        $this->entrarComoAdministrador();
        User::factory()->create(['email' => 'paulo@defesacivil.gov.br']);

        $this->postJson('/api/usuarios', $this->dadosNovoUsuario(['password' => '1234567', 'perfil' => 'chefe']))
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Já existe uma conta com este e-mail.')
            ->assertJsonPath('errors.password.0', 'A senha precisa ter pelo menos 8 caracteres.')
            ->assertJsonPath('errors.perfil.0', 'Perfil inválido. Use vistoriador ou administrador.');

        $this->assertDatabaseCount('users', 2);
    }

    public function test_desativar_encerra_o_acesso_em_todos_os_aparelhos(): void
    {
        $this->entrarComoAdministrador();
        $vistoriador = User::factory()->create();
        $vistoriador->createToken('celular');
        $vistoriador->createToken('navegador');

        $this->postJson("/api/usuarios/{$vistoriador->id}/desativar")
            ->assertOk()
            ->assertJsonPath('usuario.ativo', false);

        $this->assertFalse($vistoriador->fresh()->ativo);
        $this->assertSame(0, $vistoriador->tokens()->count());
    }

    public function test_administrador_nao_desativa_a_propria_conta(): void
    {
        $admin = $this->entrarComoAdministrador();

        $this->postJson("/api/usuarios/{$admin->id}/desativar")
            ->assertForbidden()
            ->assertJsonPath('message', 'Você não pode desativar a sua própria conta.');

        $this->assertTrue($admin->fresh()->ativo);
    }

    public function test_reativar_devolve_o_acesso(): void
    {
        $this->entrarComoAdministrador();
        $vistoriador = User::factory()->desativado()->create();

        $this->postJson("/api/usuarios/{$vistoriador->id}/reativar")
            ->assertOk()
            ->assertJsonPath('usuario.ativo', true);

        $this->assertTrue($vistoriador->fresh()->ativo);

        // O token dele volta a valer (o login de conta ativa está em PerfilUsuarioTest).
        $token = $vistoriador->createToken('celular')->plainTextToken;
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('id', $vistoriador->id);
    }

    public function test_redefinir_senha_exige_troca_e_encerra_o_acesso_antigo(): void
    {
        $this->entrarComoAdministrador();
        $vistoriador = User::factory()->create();
        $vistoriador->createToken('celular');

        $this->postJson("/api/usuarios/{$vistoriador->id}/redefinir-senha", ['nova_senha' => 'provisoria123'])
            ->assertOk()
            ->assertJsonPath('usuario.deve_trocar_senha', true);

        $vistoriador->refresh();
        $this->assertTrue(Hash::check('provisoria123', $vistoriador->password));
        $this->assertTrue($vistoriador->deve_trocar_senha);
        $this->assertSame(0, $vistoriador->tokens()->count());
    }

    public function test_redefinir_senha_valida_o_tamanho(): void
    {
        $this->entrarComoAdministrador();
        $vistoriador = User::factory()->create();

        $this->postJson("/api/usuarios/{$vistoriador->id}/redefinir-senha", ['nova_senha' => 'curta'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.nova_senha.0', 'A nova senha precisa ter pelo menos 8 caracteres.');

        $this->assertTrue(Hash::check('password', $vistoriador->fresh()->password));
    }

    public function test_administrador_nao_redefine_a_propria_senha_por_aqui(): void
    {
        $admin = $this->entrarComoAdministrador();

        $this->postJson("/api/usuarios/{$admin->id}/redefinir-senha", ['nova_senha' => 'provisoria123'])
            ->assertForbidden();

        $this->assertTrue(Hash::check('password', $admin->fresh()->password));
    }

    public function test_usuario_inexistente_responde_404(): void
    {
        $this->entrarComoAdministrador();

        $this->postJson('/api/usuarios/999/desativar')->assertNotFound();
    }
}
