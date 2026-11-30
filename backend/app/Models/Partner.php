<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Legacy partner organisation model.
 *
 * Supabase/PostgREST is the active data path; this model exists only so the
 * retained Laravel reference code does not contain a broken relation.
 */
#[Fillable([
    'name',
    'slug',
    'description',
    'website',
    'logo_url',
    'status',
    'created_by',
    'approved_by',
])]
class Partner extends Model
{
    use HasFactory;

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'partner_id');
    }

    public function courses(): HasMany
    {
        return $this->hasMany(PartnerCourse::class, 'partner_id');
    }
}
