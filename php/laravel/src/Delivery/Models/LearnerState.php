<?php

namespace WebNubs\Laravel\Delivery\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One widget's stored state for one learner in one content id.
 *
 * `value` is the canonical JSON text (AttemptRecord) and deliberately has NO cast. Laravel's
 * array/json/collection casts decode in assoc mode, which turns `{}` into `[]` and `{"0":"z"}`
 * into `["z"]`: a learner's state would silently change shape.
 *
 * @property int $id
 * @property string $learner_key
 * @property string $content_id
 * @property string $widget_id
 * @property string $value
 */
class LearnerState extends Model
{
    protected $table = 'webnubs_learner_states';

    protected $fillable = ['learner_key', 'content_id', 'widget_id', 'value'];
}
