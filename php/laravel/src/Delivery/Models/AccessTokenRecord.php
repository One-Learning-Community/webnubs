<?php

namespace WebNubs\Laravel\Delivery\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A bearer credential row: one learner, one content id, a short life. Only the SHA-256 of the
 * token is kept; the token itself exists in the page that received it and nowhere else.
 *
 * @property string $token_hash
 * @property string $learner_key
 * @property string $content_id
 * @property \Illuminate\Support\Carbon $expires_at
 */
class AccessTokenRecord extends Model
{
    protected $table = 'webnubs_access_tokens';

    protected $fillable = ['token_hash', 'learner_key', 'content_id', 'expires_at'];

    protected function casts(): array
    {
        return ['expires_at' => 'datetime'];
    }
}
