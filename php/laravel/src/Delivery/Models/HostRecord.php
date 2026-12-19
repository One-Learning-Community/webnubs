<?php

namespace WebNubs\Laravel\Delivery\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * The viewer's own record of what it observed, for one learner in one content id. Opaque here:
 * the viewer writes it and reads it back. `value` is canonical JSON text with no cast, for the
 * reason LearnerState gives.
 *
 * @property int $id
 * @property string $learner_key
 * @property string $content_id
 * @property string $value
 */
class HostRecord extends Model
{
    protected $table = 'webnubs_host_records';

    protected $fillable = ['learner_key', 'content_id', 'value'];
}
