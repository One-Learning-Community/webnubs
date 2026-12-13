<?php

namespace WebNubs\Laravel\Delivery\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One telemetry event, stored as the viewer handed it to the adapter.
 *
 * `event` is canonical JSON text with NO cast, for the same shape-preservation reason as
 * LearnerState::$value. Nothing learner-identifying is added to it: the learner join is the
 * separate `learner_key` column (TELEMETRY-022/-023).
 *
 * @property int $id
 * @property string $learner_key
 * @property string $content_id
 * @property string|null $widget_id
 * @property string $verb
 * @property string $event
 */
class LearningEvent extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'webnubs_learning_events';

    protected $fillable = ['learner_key', 'content_id', 'widget_id', 'verb', 'event'];
}
