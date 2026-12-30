<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/**
 * Cria o primeiro administrador do sistema, que depois cadastra os
 * vistoriadores pelo app. Feito para rodar no servidor a cada deploy: se já
 * existe um administrador ativo, não faz nada.
 *
 * Os dados vêm de ADMIN_NOME, ADMIN_EMAIL e ADMIN_SENHA (`auth.admin_inicial`);
 * o que faltar é perguntado na tela.
 */
class CriarAdministrador extends Command
{
    protected $signature = 'usuario:criar-admin';

    protected $description = 'Cria o primeiro administrador (só se ainda não existir um administrador ativo)';

    private const VARIAVEIS = ['nome' => 'ADMIN_NOME', 'email' => 'ADMIN_EMAIL', 'senha' => 'ADMIN_SENHA'];

    public function handle(): int
    {
        $jaExiste = User::where('perfil', User::PERFIL_ADMINISTRADOR)->where('ativo', true)->exists();
        if ($jaExiste) {
            $this->info('Já existe um administrador ativo. Nada foi feito.');
            return self::SUCCESS;
        }

        $config = array_filter((array) config('auth.admin_inicial', []), fn ($valor) => filled($valor));

        $faltando = array_diff_key(self::VARIAVEIS, $config);
        if ($faltando && !$this->input->isInteractive()) {
            $this->error('Faltam ' . implode(', ', $faltando) . ' no .env. Preencha ou rode o comando sem --no-interaction.');
            return self::FAILURE;
        }

        $nome = trim((string) ($config['nome'] ?? $this->ask('Nome')));
        $email = trim((string) ($config['email'] ?? $this->ask('E-mail')));

        $senhaDoEnv = isset($config['senha']);
        if ($senhaDoEnv) {
            $senha = (string) $config['senha'];
        } else {
            $senha = (string) $this->secret('Senha (mínimo ' . User::SENHA_MINIMA . ' caracteres)');
            if ($senha !== (string) $this->secret('Confirme a senha')) {
                $this->error('As senhas não conferem. Nada foi criado.');
                return self::FAILURE;
            }
        }

        $validador = Validator::make(
            ['nome' => $nome, 'email' => $email, 'senha' => $senha],
            [
                'nome' => 'required|string|max:255',
                'email' => 'required|string|email|max:255|unique:users,email',
                'senha' => 'required|string|min:' . User::SENHA_MINIMA,
            ],
            [
                'nome.required' => 'Informe o nome.',
                'nome.max' => 'O nome pode ter no máximo :max caracteres.',
                'email.required' => 'Informe o e-mail.',
                'email.email' => 'O e-mail informado não é válido.',
                'email.max' => 'O e-mail pode ter no máximo :max caracteres.',
                'email.unique' => 'Já existe uma conta com este e-mail. Ela não foi alterada.',
                'senha.required' => 'Informe a senha.',
                'senha.min' => 'A senha precisa ter pelo menos :min caracteres.',
            ]
        );

        if ($validador->fails()) {
            foreach ($validador->errors()->all() as $mensagem) {
                $this->error($mensagem);
            }
            return self::FAILURE;
        }

        // A senha do .env fica escrita no servidor: precisa ser trocada.
        $deveTrocarSenha = $senhaDoEnv
            || $this->confirm('Exigir que o administrador troque a senha no primeiro acesso?', true);

        $admin = new User(['name' => $nome, 'email' => $email, 'password' => $senha]);
        $admin->perfil = User::PERFIL_ADMINISTRADOR;
        $admin->deve_trocar_senha = $deveTrocarSenha;
        $admin->save();

        $this->info("Administrador criado: {$admin->email}.");
        if ($senhaDoEnv) {
            $this->warn('Apague ADMIN_SENHA do .env (e rode php artisan config:cache de novo, se usar cache de configuração).');
        }

        return self::SUCCESS;
    }
}
