<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Auth\Access\Response;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Conta desativada perde o acesso na hora, mesmo que o aparelho ainda
        // guarde um token dela (os tokens não expiram).
        Sanctum::authenticateAccessTokensUsing(
            fn (PersonalAccessToken $token, bool $isValid): bool => $isValid && (bool) $token->tokenable?->ativo
        );

        Gate::define('gerenciar-usuarios', fn (User $user) => $user->ehAdministrador()
            ? Response::allow()
            : Response::deny('Apenas o administrador pode gerenciar usuários.'));

        Gate::define('homologar-vistorias', fn (User $user) => $user->ehAdministrador()
            ? Response::allow()
            : Response::deny('Apenas o administrador pode homologar vistorias.'));

        // Por e-mail e endereço de rede: segura quem tenta adivinhar uma senha
        // sem travar o escritório inteiro, que sai pelo mesmo IP.
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(5)
            ->by(Str::lower(trim((string) $request->input('email'))) . '|' . $request->ip())
            ->response(fn (Request $request, array $headers) => response()->json([
                'message' => 'Muitas tentativas de login. Aguarde um minuto e tente de novo.',
            ], 429, $headers)));
    }
}
