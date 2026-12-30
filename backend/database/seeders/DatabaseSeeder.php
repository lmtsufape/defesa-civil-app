<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // A conta de teste tem senha conhecida ("password"): nunca no servidor.
        // O administrador de verdade é criado com `php artisan usuario:criar-admin`.
        if (!app()->environment(['local', 'testing'])) {
            $this->command?->warn('DatabaseSeeder só roda em ambiente local. Nada foi criado.');
            return;
        }

        // User::factory(10)->create();

        User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
        ]);
    }
}
