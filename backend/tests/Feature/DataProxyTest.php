<?php

namespace Tests\Feature;

use App\Http\Controllers\DataProxyController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DataProxyTest extends TestCase
{
    public function test_data_requests_require_authentication(): void
    {
        $this->getJson('/api/data/users')->assertUnauthorized()->assertJsonPath('message', 'Unauthenticated.');
    }

    public function test_proxy_returns_a_recoverable_error_when_the_data_service_is_unavailable(): void
    {
        config(['services.postgrest.url' => 'https://data.example.test', 'services.postgrest.jwt_secret' => str_repeat('x', 64)]);
        Http::preventStrayRequests();
        Http::fake(['https://data.example.test/users' => Http::failedConnection()]);
        $request = Request::create('/api/data/users');
        $request->attributes->set('auth_user', (object) ['auth_user_id' => '00000000-0000-0000-0000-000000000001', 'email' => 'learner@example.test']);
        $response = app(DataProxyController::class)($request, 'users');
        $this->assertSame(503, $response->getStatusCode());
        $this->assertSame('The academy data service is temporarily unavailable. Please try again.', json_decode($response->getContent(), true)['message']);
        Http::assertSentCount(1);
    }
}
