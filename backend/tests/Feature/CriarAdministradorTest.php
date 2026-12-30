<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CriarAdministradorTest extends TestCase
{
    use CriaTabelasFormulario;

    private const PERGUNTA_SENHA = 'Senha (mínimo 8 caracteres)';
    private const PERGUNTA_TROCA = 'Exigir que o administrador troque a senha no primeiro acesso?';

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarTabelasFormulario();

        // Não depende do que estiver no .env da máquina.
        $this->definirEnv([]);
    }

    private function definirEnv(array $valores): void
    {
        config(['auth.admin_inicial' => array_merge(['nome' => null, 'email' => null, 'senha' => null], $valores)]);
    }

    private function envCompleto(string $email = 'maria@defesacivil.gov.br'): void
    {
        $this->definirEnv(['nome' => 'Maria Souza', 'email' => $email, 'senha' => 'temporaria123']);
    }

    public function test_cria_o_administrador_pelo_env_sem_perguntar_nada(): void
    {
        $this->envCompleto();

        $this->artisan('usuario:criar-admin', ['--no-interaction' => true])
            ->expectsOutputToContain('Administrador criado: maria@defesacivil.gov.br.')
            ->expectsOutputToContain('Apague ADMIN_SENHA')
            ->assertSuccessful();

        $admin = User::where('email', 'maria@defesacivil.gov.br')->firstOrFail();
        $this->assertTrue($admin->ehAdministrador());
        $this->assertTrue($admin->ativo);
        $this->assertTrue($admin->deve_trocar_senha);
        $this->assertSame('Maria Souza', $admin->name);
        $this->assertTrue(Hash::check('temporaria123', $admin->password));
    }

    public function test_nao_faz_nada_quando_ja_existe_administrador_ativo(): void
    {
        User::factory()->administrador()->create();
        $this->envCompleto('outro@defesacivil.gov.br');

        $this->artisan('usuario:criar-admin', ['--no-interaction' => true])
            ->expectsOutputToContain('Já existe um administrador ativo')
            ->assertSuccessful();

        $this->assertDatabaseCount('users', 1);
    }

    public function test_cria_quando_o_unico_administrador_esta_desativado(): void
    {
        User::factory()->administrador()->desativado()->create();
        $this->envCompleto();

        $this->artisan('usuario:criar-admin', ['--no-interaction' => true])->assertSuccessful();

        $this->assertTrue(User::where('email', 'maria@defesacivil.gov.br')->firstOrFail()->ehAdministrador());
    }

    public function test_pergunta_na_tela_o_que_falta_no_env(): void
    {
        $this->definirEnv(['email' => 'maria@defesacivil.gov.br']);

        $this->artisan('usuario:criar-admin')
            ->expectsQuestion('Nome', 'Maria Souza')
            ->expectsQuestion(self::PERGUNTA_SENHA, 'minhasenha123')
            ->expectsQuestion('Confirme a senha', 'minhasenha123')
            ->expectsConfirmation(self::PERGUNTA_TROCA, 'no')
            ->assertSuccessful();

        $admin = User::where('email', 'maria@defesacivil.gov.br')->firstOrFail();
        $this->assertTrue($admin->ehAdministrador());
        $this->assertFalse($admin->deve_trocar_senha);
        $this->assertTrue(Hash::check('minhasenha123', $admin->password));
    }

    public function test_senhas_diferentes_nao_criam_a_conta(): void
    {
        $this->artisan('usuario:criar-admin')
            ->expectsQuestion('Nome', 'Maria Souza')
            ->expectsQuestion('E-mail', 'maria@defesacivil.gov.br')
            ->expectsQuestion(self::PERGUNTA_SENHA, 'minhasenha123')
            ->expectsQuestion('Confirme a senha', 'outrasenha123')
            ->expectsOutputToContain('As senhas não conferem')
            ->assertFailed();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_email_ja_cadastrado_nao_e_alterado(): void
    {
        $vistoriador = User::factory()->create(['email' => 'maria@defesacivil.gov.br']);
        $this->envCompleto();

        $this->artisan('usuario:criar-admin', ['--no-interaction' => true])
            ->expectsOutputToContain('Já existe uma conta com este e-mail')
            ->assertFailed();

        $vistoriador->refresh();
        $this->assertFalse($vistoriador->ehAdministrador());
        $this->assertTrue(Hash::check('password', $vistoriador->password));
        $this->assertDatabaseCount('users', 1);
    }

    public function test_senha_curta_e_recusada(): void
    {
        $this->definirEnv(['nome' => 'Maria Souza', 'email' => 'maria@defesacivil.gov.br', 'senha' => '1234567']);

        $this->artisan('usuario:criar-admin', ['--no-interaction' => true])
            ->expectsOutputToContain('A senha precisa ter pelo menos 8 caracteres.')
            ->assertFailed();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_sem_env_e_sem_terminal_falha_avisando_o_que_falta(): void
    {
        $this->definirEnv(['nome' => 'Maria Souza']);

        $this->artisan('usuario:criar-admin', ['--no-interaction' => true])
            ->expectsOutputToContain('Faltam ADMIN_EMAIL, ADMIN_SENHA no .env')
            ->assertFailed();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_seeder_cria_a_conta_de_teste_so_fora_do_servidor(): void
    {
        $this->artisan('db:seed')->assertSuccessful();
        $this->assertDatabaseHas('users', ['email' => 'test@example.com']);

        User::query()->delete();
        $this->app['env'] = 'production';

        $this->artisan('db:seed', ['--force' => true])
            ->expectsOutputToContain('DatabaseSeeder só roda em ambiente local')
            ->assertSuccessful();
        $this->assertDatabaseCount('users', 0);
    }
}
