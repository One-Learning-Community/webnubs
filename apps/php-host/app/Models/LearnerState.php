<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One widget's stored state for one learner in one content instance.
 *
 * `value` is the canonical JSON text (App\Grout\State\AttemptRecord) and deliberately has NO
 * cast. Laravel's array/json/collection casts decode in assoc mode, which turns `{}` into
 * `[]` and `{"0":"z"}` into `["z"]` — a learner's state would silently change shape.
 *
 * @property int $id
 * @property string $learner_key
 * @property int $content_instance_id
 * @property string $widget_id
 * @property string $value
 */
class LearnerState extends Model
{
    protected $fillable = ['learner_key', 'content_instance_id', 'widget_id', 'value'];
}
