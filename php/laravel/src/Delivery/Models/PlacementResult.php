<?php

namespace WebNubs\Laravel\Delivery\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * The latest result the viewer reported for one placed entry, for one learner. `score_value` is
 * null exactly when `score_state` is `absent`: an absent score is never stored as a zero
 * (CONTAINER-015).
 *
 * @property int $id
 * @property string $learner_key
 * @property string $content_id
 * @property string $widget_id
 * @property string $score_state
 * @property string|null $score_value
 * @property bool $ungradable
 * @property bool $attempted
 * @property bool $responded
 * @property bool $complete
 */
class PlacementResult extends Model
{
    protected $table = 'webnubs_placement_results';

    protected $fillable = [
        'learner_key', 'content_id', 'widget_id', 'score_state', 'score_value',
        'ungradable', 'attempted', 'responded', 'complete',
    ];

    protected $casts = [
        'ungradable' => 'boolean',
        'attempted' => 'boolean',
        'responded' => 'boolean',
        'complete' => 'boolean',
    ];
}
