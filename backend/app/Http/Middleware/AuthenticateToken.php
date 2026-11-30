<?php

namespace App\Http\Middleware;

use App\Support\AuthStore;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if (! $token) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $session = AuthStore::findSession($token);

        if (! $session) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        if ((int) $session['user']->force_password_change === 1 && ! $request->is('api/auth/*')) {
            return response()->json(['message' => 'Set a new password before accessing the academy.', 'code' => 'PASSWORD_CHANGE_REQUIRED'], 403);
        }

        $request->attributes->set('auth_user', $session['user']);
        $request->attributes->set('auth_token_hash', $session['token_hash']);

        return $next($request);
    }
}
