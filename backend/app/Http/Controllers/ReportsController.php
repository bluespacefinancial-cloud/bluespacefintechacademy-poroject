<?php

namespace App\Http\Controllers;

use App\Models\Certification;
use App\Models\Cohort;
use App\Models\Placement;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Legacy report controller.
 *
 * These endpoints are not routed: the current client reads reports directly
 * from Supabase. The class is retained as a reference and kept syntactically
 * valid; do not expose it without an authorization review.
 */
class ReportsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $reportType = $request->query('type', 'summary');

        switch ($reportType) {
            case 'cohorts':
                return $this->cohortReport($request);
            case 'submissions':
                return $this->submissionsReport($request);
            case 'placements':
                return $this->placementsReport($request);
            case 'certifications':
                return $this->certificationsReport($request);
            case 'users':
                return $this->usersReport($request);
            default:
                return response()->json(['error' => 'Invalid report type'], 400);
        }
    }

    protected function cohortReport(Request $request): JsonResponse
    {
        $cohorts = Cohort::with(['enrolments' => function ($query) {
            $query->select('cohort_id', 'user_id', 'status');
        }])->get();

        $data = $cohorts->map(function ($cohort) {
            $enrolments = $cohort->enrolments;
            $total = $enrolments->count();
            $completed = $enrolments->where('status', 'completed')->count();

            return [
                'id' => $cohort->id,
                'name' => $cohort->name,
                'total_enrolments' => $total,
                'active_enrolments' => $enrolments->where('status', 'active')->count(),
                'completed_enrolments' => $completed,
                'completion_rate' => $total > 0 ? round(($completed / $total) * 100, 2) : 0,
            ];
        });

        return response()->json($data);
    }

    protected function submissionsReport(Request $request): JsonResponse
    {
        $user = $this->legacyUser($request);
        $query = Submission::with(['user', 'lab']);

        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        if ($user->type !== 'Administrator') {
            $query->where('user_id', $user->id);
        }

        if ($request->has('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        $data = $query->get()->map(function ($submission) {
            return [
                'id' => $submission->id,
                'title' => $submission->lab?->title ?? 'Unknown',
                'student' => $submission->user->name,
                'status' => $submission->status,
                'score' => $submission->score,
                'submitted_at' => $submission->submitted_at,
            ];
        });

        return response()->json($data);
    }

    protected function placementsReport(Request $request): JsonResponse
    {
        $user = $this->legacyUser($request);

        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $query = Placement::with('user');

        if ($user->type !== 'Administrator') {
            $query->where('user_id', $user->id);
        }

        return response()->json($query->get());
    }

    protected function certificationsReport(Request $request): JsonResponse
    {
        $user = $this->legacyUser($request);

        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $query = Certification::with('user');

        if ($user->type !== 'Administrator') {
            $query->where('user_id', $user->id);
        }

        return response()->json($query->get());
    }

    protected function usersReport(Request $request): JsonResponse
    {
        $user = $this->legacyUser($request);

        if (! $user || $user->type !== 'Administrator') {
            return response()->json(['error' => 'Unauthorized'], 403);
        }

        $users = User::select('id', 'name', 'email', 'type', 'is_active', 'created_at')->get();

        return response()->json($users);
    }

    /**
     * The custom `auth.token` middleware exposes the profile as a request
     * attribute rather than setting Laravel's authenticated user.
     */
    private function legacyUser(Request $request): ?User
    {
        $user = $request->attributes->get('auth_user') ?? $request->user();

        return $user instanceof User ? $user : null;
    }
}
