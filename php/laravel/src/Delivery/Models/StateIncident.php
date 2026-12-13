<?php

namespace WebNubs\Laravel\Delivery\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A refused write (`write_refused`, STATE-018) or a widget-reported discard (`discarded`,
 * STATE-007), kept where an operator can retrieve it.
 *
 * `source` is null for an incident this server observed or a discard a widget reported, and
 * `client-reported` for a write the browser's viewer refused before it reached the server.
 *
 * `detail` may be cast: it is host-generated numbers and strings, never learner data.
 *
 * @property int $id
 * @property string $learner_key
 * @property string $content_id
 * @property string $widget_id
 * @property string $kind
 * @property string|null $source
 * @property string|null $code
 * @property string|null $reason
 * @property array<string, mixed>|null $detail
 */
class StateIncident extends Model
{
    public const UPDATED_AT = null;

    public const WRITE_REFUSED = 'write_refused';

    public const DISCARDED = 'discarded';

    /** A write the browser's viewer refused and reported; the server never received it. */
    public const CLIENT_REPORTED = 'client-reported';

    protected $table = 'webnubs_state_incidents';

    protected $fillable = ['learner_key', 'content_id', 'widget_id', 'kind', 'source', 'code', 'reason', 'detail'];

    protected function casts(): array
    {
        return [
            'detail' => 'array',
        ];
    }
}
