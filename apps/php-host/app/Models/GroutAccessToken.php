<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/**
 * A bearer credential for the state, events and incidents endpoints: one learner, one content
 * instance, a short life. Only the SHA-256 of the token is kept; the token itself exists in the
 * page that received it and nowhere else. `content_instance_id` is the content's public id, the
 * contentInstanceId the viewer sees.
 */
class GroutAccessToken extends Model
{
    use Prunable;

    protected $fillable = ['token_hash', 'learner_key', 'content_instance_id', 'expires_at'];

    protected function casts(): array
    {
        return ['expires_at' => 'datetime'];
    }

    public function prunable(): Builder
    {
        return static::where('expires_at', '<', now());
    }
}
