<?php

namespace App\Http\Requests\Grout;

use App\Grout\Learner\LearnerResolver;
use App\Grout\State\StateScope;
use App\Models\ContentInstance;
use Illuminate\Foundation\Http\FormRequest;

/**
 * A request addressed to one widget's state: /grout/state/{content}/{widget}.
 *
 * SCOPE IS NEVER TAKEN FROM THE REQUEST BODY OR QUERY. The content and widget come from the
 * route alone — `{content}` is already route-model-bound by public_id, so an unknown one has
 * 404'd before this runs — and the learner comes from the LearnerResolver alone. A widget not
 * in the content's envelope is a 404 before anything is decoded or written.
 */
class ScopedStateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [];
    }

    protected function prepareForValidation(): void
    {
        $content = $this->route('content');

        if (! $content instanceof ContentInstance || ! $content->hasWidget((string) $this->route('widget'))) {
            abort(404);
        }
    }

    public function scope(LearnerResolver $learners): StateScope
    {
        return new StateScope($learners->current($this), $this->route('content'), (string) $this->route('widget'));
    }
}
