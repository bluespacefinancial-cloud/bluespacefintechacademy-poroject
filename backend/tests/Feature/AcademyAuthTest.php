<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\AuthStore;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class AcademyAuthTest extends TestCase
{
    /** Temporary tables shadow the academy tables on this connection only. */
    private function prepareDatabase(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Run with the development PostgreSQL connection; all fixtures use temporary tables.');
        }
        DB::beginTransaction();
        $this->beforeApplicationDestroyed(function (): void {
            while (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
        });
        DB::unprepared(<<<'SQL'
            CREATE TEMP TABLE users (
              id bigserial PRIMARY KEY, auth_user_id uuid NOT NULL, name varchar(191) NOT NULL,
              email varchar(191) UNIQUE NOT NULL, password text, type varchar(30) DEFAULT 'Student',
              is_active smallint DEFAULT 1, force_password_change smallint DEFAULT 0,
              avatar text, phone text, student_id text, partner_id bigint, last_login_at timestamptz,
              created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
            ) ON COMMIT DROP;
            CREATE TEMP TABLE academy_applications (
              id bigserial PRIMARY KEY, auth_user_id uuid, user_id bigint, name text, email text,
              phone text, requested_role text, track text, organisation text, motivation text,
              website text, teaching_domains text[], teaching_experience text, partnership_focus text,
              partnership_details text, status text DEFAULT 'pending'
            ) ON COMMIT DROP;
            CREATE TEMP TABLE auth_tokens (
              id uuid DEFAULT gen_random_uuid(), user_id bigint, token_hash text UNIQUE,
              created_at timestamptz, last_used_at timestamptz, expires_at timestamptz
            ) ON COMMIT DROP;
            CREATE TEMP TABLE password_resets (
              id uuid DEFAULT gen_random_uuid(), user_id bigint, token_hash text UNIQUE,
              created_at timestamptz, used_at timestamptz, expires_at timestamptz
            ) ON COMMIT DROP;
            GRANT ALL ON users, academy_applications, auth_tokens, password_resets TO service_role;
            GRANT ALL ON SEQUENCE users_id_seq, academy_applications_id_seq TO service_role;
            SQL);
    }

    private function account(array $attributes = []): User
    {
        return User::factory()->create(array_merge([
            'auth_user_id' => (string) Str::uuid(),
            'email' => 'learner@example.test',
            'password' => 'Valid-password-42',
            'type' => 'Student',
            'is_active' => 1,
            'force_password_change' => 0,
        ], $attributes));
    }

    public function test_wrong_portal_does_not_issue_a_session(): void
    {
        $this->prepareDatabase();
        $this->account();
        $this->postJson('/api/auth/login', ['email' => 'learner@example.test', 'password' => 'Valid-password-42', 'expected_role' => 'Partner'])
            ->assertForbidden()->assertJsonPath('code', 'WRONG_PORTAL');
        $this->assertDatabaseCount('auth_tokens', 0);
    }

    public function test_valid_login_returns_an_opaque_session_and_partner_profile(): void
    {
        $this->prepareDatabase();
        $this->account(['type' => 'Partner', 'partner_id' => 22]);
        $response = $this->postJson('/api/auth/login', ['email' => 'LEARNER@example.test', 'password' => 'Valid-password-42', 'expected_role' => 'Partner'])->assertOk();
        $token = $response->json('session.access_token');
        $this->assertSame(64, strlen($token));
        $this->assertStringNotContainsString('.', $token);
        $this->assertDatabaseHas('auth_tokens', ['token_hash' => hash('sha256', $token)]);
        $this->withToken($token)->getJson('/api/auth/profile')->assertOk()->assertJsonPath('partner_id', 22)->assertJsonMissingPath('password');
    }

    public function test_invalid_password_and_unknown_account_have_the_same_response(): void
    {
        $this->prepareDatabase();
        $this->account();
        foreach (['learner@example.test', 'unknown@example.test'] as $email) {
            $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'wrong'])
                ->assertUnauthorized()->assertExactJson(['message' => 'Invalid email or password.']);
        }
    }

    public function test_inactive_account_cannot_sign_in(): void
    {
        $this->prepareDatabase();
        $this->account(['is_active' => 0]);
        $this->postJson('/api/auth/login', ['email' => 'learner@example.test', 'password' => 'Valid-password-42'])
            ->assertForbidden()->assertJsonPath('code', 'ACCOUNT_INACTIVE');
        $this->assertDatabaseCount('auth_tokens', 0);
    }

    public function test_application_creates_an_inactive_profile_and_pending_application(): void
    {
        $this->prepareDatabase();
        $this->postJson('/api/auth/apply', ['email' => 'new@example.test', 'name' => 'New Fellow', 'password' => 'A long passphrase', 'role' => 'Student', 'track' => 'Finsoft'])
            ->assertCreated()->assertJsonPath('submitted', true);
        $this->assertDatabaseHas('users', ['email' => 'new@example.test', 'is_active' => 0]);
        $this->assertDatabaseHas('academy_applications', ['email' => 'new@example.test', 'status' => 'pending', 'track' => 'Finsoft']);
        $this->assertDatabaseCount('auth_tokens', 0);
    }

    public function test_duplicate_application_cannot_replace_an_existing_account(): void
    {
        $this->prepareDatabase();
        $this->account(['type' => 'Partner', 'partner_id' => 22]);
        $this->postJson('/api/auth/apply', ['email' => 'learner@example.test', 'name' => 'Replacement', 'password' => 'Replacement-42', 'role' => 'Student', 'track' => 'Finsoft'])->assertConflict();
        $this->assertDatabaseHas('users', ['email' => 'learner@example.test', 'type' => 'Partner', 'partner_id' => 22, 'is_active' => 1]);
        $this->assertDatabaseCount('academy_applications', 0);
    }

    public function test_password_change_revokes_every_existing_session(): void
    {
        $this->prepareDatabase();
        $user = $this->account();
        $token = AuthStore::createToken((object) $user->getAttributes())['token'];
        AuthStore::createToken((object) $user->getAttributes());
        $this->withToken($token)->postJson('/api/auth/change-password', ['current_password' => 'Valid-password-42', 'new_password' => 'A different passphrase'])->assertOk();
        $this->assertDatabaseCount('auth_tokens', 0);
        $this->assertTrue(password_verify('A different passphrase', DB::table('users')->where('id', $user->id)->value('password')));
    }

    public function test_generic_user_update_requires_current_password_for_credentials(): void
    {
        $this->prepareDatabase();
        $user = $this->account();
        $token = AuthStore::createToken((object) $user->getAttributes())['token'];
        $this->withToken($token)->postJson('/api/auth/update-user', ['password' => 'Unapproved change'])->assertUnauthorized();
        $this->assertTrue(password_verify('Valid-password-42', DB::table('users')->where('id', $user->id)->value('password')));
    }

    public function test_recovery_does_not_disclose_a_reset_token_even_with_debug_enabled(): void
    {
        $this->prepareDatabase();
        $this->account();
        config(['app.debug' => true]);
        Mail::fake();
        foreach (['learner@example.test', 'unknown@example.test'] as $email) {
            $this->postJson('/api/auth/forgot-password', ['email' => $email])->assertOk()->assertExactJson(['sent' => true]);
        }
        $this->assertDatabaseCount('password_resets', 1);
        // Raw-message closures do not produce a Mailable; fake transport prevents delivery.
        Mail::assertNothingSent();
    }

    public function test_recovery_token_is_single_use_and_revokes_sessions(): void
    {
        $this->prepareDatabase();
        $user = $this->account();
        $token = str_repeat('a', 64);
        DB::table('password_resets')->insert(['user_id' => $user->id, 'token_hash' => hash('sha256', $token), 'created_at' => now(), 'expires_at' => now()->addHour()]);
        AuthStore::createToken((object) $user->getAttributes());
        $this->postJson('/api/auth/reset-password', ['token' => $token, 'password' => 'New secure phrase'])->assertOk()->assertJsonPath('updated', true);
        $this->postJson('/api/auth/reset-password', ['token' => $token, 'password' => 'Another secure phrase'])->assertUnprocessable();
        $this->assertDatabaseCount('auth_tokens', 0);
        $this->assertTrue(password_verify('New secure phrase', DB::table('users')->where('id', $user->id)->value('password')));
    }

    public function test_idle_session_cannot_access_the_academy(): void
    {
        $this->prepareDatabase();
        $this->freezeTime();
        $user = $this->account();
        $token = AuthStore::createToken((object) $user->getAttributes())['token'];
        $this->travel(31)->minutes();
        $this->withToken($token)->getJson('/api/auth/profile')->assertUnauthorized();
    }

    public function test_forced_password_change_blocks_data_access_until_completed(): void
    {
        $this->prepareDatabase();
        $user = $this->account(['force_password_change' => 1]);
        $token = AuthStore::createToken((object) $user->getAttributes())['token'];
        $this->withToken($token)->getJson('/api/data/users')->assertForbidden()->assertJsonPath('code', 'PASSWORD_CHANGE_REQUIRED');
        $this->withToken($token)->postJson('/api/auth/update-user', ['password' => 'My replacement phrase'])->assertOk();
        $this->assertDatabaseHas('users', ['id' => $user->id, 'force_password_change' => 0]);
        $this->assertDatabaseCount('auth_tokens', 0);
    }

    public function test_login_attempt_limit_is_enforced_on_the_server(): void
    {
        $this->prepareDatabase();
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/auth/login', ['email' => 'limited@example.test', 'password' => 'wrong'])->assertUnauthorized();
        }
        $this->postJson('/api/auth/login', ['email' => 'limited@example.test', 'password' => 'wrong'])->assertTooManyRequests()->assertHeader('Retry-After');
    }

    public function test_instructor_application_requires_teaching_details(): void
    {
        $this->prepareDatabase();
        $this->postJson('/api/auth/apply', ['email' => 'faculty@example.test', 'name' => 'Faculty Applicant', 'password' => 'My unique passphrase', 'role' => 'Instructor'])
            ->assertUnprocessable()->assertJsonPath('message', 'Choose teaching domains and describe your relevant experience.');
        $this->assertDatabaseCount('users', 0);
    }

    public function test_partner_application_requires_organisation_details(): void
    {
        $this->prepareDatabase();
        $this->postJson('/api/auth/apply', ['email' => 'supplier@example.test', 'name' => 'Course Supplier', 'password' => 'My unique passphrase', 'role' => 'Partner'])
            ->assertUnprocessable()->assertJsonPath('message', 'Partner applications require an organisation, partnership focus, and details.');
        $this->assertDatabaseCount('users', 0);
    }
}
