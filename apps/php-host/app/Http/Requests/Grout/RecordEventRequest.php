<?php

namespace App\Http\Requests\Grout;

use App\Grout\State\AttemptRecord;
use App\Models\ContentInstance;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;
use JsonException;
use stdClass;

/**
 * A POST of one telemetry event: `{contentInstanceId, widgetId, event}`.
 *
 * `contentInstanceId` and `widgetId` are the attribution the VIEWER derived and handed the
 * adapter through its sink (TELEMETRY-021); they are checked against the envelope, so a
 * request can file an event only under a widget the content actually has, and only for the
 * session's own learner. `event` is stored exactly as decoded, in object mode.
 */
class RecordEventRequest extends FormRequest
{
    private ContentInstance $contentInstance;

    private ?string $widget;

    private stdClass $event;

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
        if (strlen($this->getContent()) > (int) config('grout.persistence.max_event_bytes')) {
            abort(413);
        }

        try {
            $body = AttemptRecord::decodeValue($this->getContent(), 1);
        } catch (JsonException $e) {
            $this->unprocessable('body', 'The body must be JSON: '.$e->getMessage());
        }

        if (! $body instanceof stdClass) {
            $this->unprocessable('body', 'The body must be a JSON object.');
        }

        $contentInstanceId = $body->contentInstanceId ?? null;
        if (! is_string($contentInstanceId)) {
            $this->unprocessable('contentInstanceId', 'contentInstanceId must be a string.');
        }

        $this->contentInstance = ContentInstance::where('public_id', $contentInstanceId)->first() ?? abort(404);

        $widgetId = $body->widgetId ?? null;
        if ($widgetId !== null && ! is_string($widgetId)) {
            $this->unprocessable('widgetId', 'widgetId must be a string or null.');
        }
        if ($widgetId !== null && ! $this->contentInstance->hasWidget($widgetId)) {
            abort(404);
        }
        $this->widget = $widgetId;

        $event = $body->event ?? null;
        if (! $event instanceof stdClass) {
            $this->unprocessable('event', 'event must be a JSON object.');
        }

        $verb = $event->verb ?? null;
        if (! is_string($verb) || $verb === '' || mb_strlen($verb) > 100) {
            $this->unprocessable('event.verb', 'event.verb must be a non-empty string of at most 100 characters.');
        }
        $this->event = $event;
    }

    public function content(): ContentInstance
    {
        return $this->contentInstance;
    }

    public function widgetId(): ?string
    {
        return $this->widget;
    }

    public function verb(): string
    {
        return $this->event->verb;
    }

    /** The event exactly as decoded, in AttemptRecord's canonical encoding. */
    public function canonicalEvent(): string
    {
        return AttemptRecord::encodeValue($this->event);
    }

    private function unprocessable(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
