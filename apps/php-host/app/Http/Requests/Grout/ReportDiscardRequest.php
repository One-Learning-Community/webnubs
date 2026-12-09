<?php

namespace App\Http\Requests\Grout;

use App\Grout\State\AttemptRecord;
use App\Models\ContentInstance;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;
use JsonException;
use stdClass;

/**
 * A POST of one client-reported incident. Exactly two shapes are accepted:
 *
 *  - a widget-reported discard (STATE-007): `{contentInstanceId, widgetId, reason}`. No `kind`
 *    member. Nothing else is read: the kind is forced to `discarded` by the store;
 *  - a write the browser's viewer refused for budget (STATE-018, F-57):
 *    `{contentInstanceId, widgetId, kind: "write_refused", code: "budget", detail}`, with no
 *    other member, where `detail` is exactly the six numeric fields of the viewer's allocator
 *    report, each a non-negative integer no larger than MAX_DETAIL_VALUE and `shortfallBytes`
 *    at least 1. The store records it with source `client-reported`.
 *
 * `widgetId` is the one boot.js resolved through the viewer (its context table, or the report
 * the viewer built for that widget), and it is checked against the envelope here. The learner
 * always comes from the resolver. Any other kind, any other code and any other member of a
 * refusal is unprocessable, so a client still cannot file under another learner, invent a
 * kind, or claim a refusal the server observed.
 */
class ReportDiscardRequest extends FormRequest
{
    public const MAX_BODY_BYTES = 4096;

    public const MAX_REASON_CHARACTERS = 200;

    /** The six fields of the viewer's allocator report a refusal carries, and nothing else. */
    public const DETAIL_FIELDS = ['bytes', 'attemptTotalBytes', 'shortfallBytes', 'capacityBytes', 'committedBytes', 'hostBookkeepingBytes'];

    /** No byte count a browser reports is believed above this. */
    public const MAX_DETAIL_VALUE = 2147483647;

    private const REFUSAL_MEMBERS = ['contentInstanceId', 'widgetId', 'kind', 'code', 'detail'];

    private ContentInstance $contentInstance;

    private string $widget;

    private ?string $discardReason = null;

    /** @var array<string, int>|null */
    private ?array $refusal = null;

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
        if (strlen($this->getContent()) > self::MAX_BODY_BYTES) {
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
        $widgetId = $body->widgetId ?? null;
        if (! is_string($contentInstanceId) || ! is_string($widgetId)) {
            $this->unprocessable('widgetId', 'contentInstanceId and widgetId must be strings.');
        }

        $this->contentInstance = ContentInstance::where('public_id', $contentInstanceId)->first() ?? abort(404);
        if (! $this->contentInstance->hasWidget($widgetId)) {
            abort(404);
        }
        $this->widget = $widgetId;

        if (property_exists($body, 'kind')) {
            $this->refusal = $this->refusalDetail($body);

            return;
        }

        $reason = $body->reason ?? null;
        if (! is_string($reason) || mb_strlen($reason) > self::MAX_REASON_CHARACTERS) {
            $this->unprocessable('reason', 'reason must be a string of at most '.self::MAX_REASON_CHARACTERS.' characters.');
        }
        $this->discardReason = $reason;
    }

    public function content(): ContentInstance
    {
        return $this->contentInstance;
    }

    public function widgetId(): string
    {
        return $this->widget;
    }

    /** Whether this is a browser-refused write rather than a discard. */
    public function isRefusal(): bool
    {
        return $this->refusal !== null;
    }

    /** @return array<string, int> the refusal's validated numeric detail */
    public function refusalDetail(stdClass $body): array
    {
        $members = array_keys(get_object_vars($body));
        sort($members);
        $allowed = self::REFUSAL_MEMBERS;
        sort($allowed);
        if ($members !== $allowed) {
            $this->unprocessable('body', 'A refused write carries exactly contentInstanceId, widgetId, kind, code and detail.');
        }
        if ($body->kind !== 'write_refused') {
            $this->unprocessable('kind', 'The only kind a client may report is write_refused.');
        }
        if ($body->code !== 'budget') {
            $this->unprocessable('code', 'The only refusal a client may report is budget.');
        }
        if (! $body->detail instanceof stdClass) {
            $this->unprocessable('detail', 'detail must be a JSON object.');
        }

        $fields = get_object_vars($body->detail);
        if (array_diff(array_keys($fields), self::DETAIL_FIELDS) !== [] || count($fields) !== count(self::DETAIL_FIELDS)) {
            $this->unprocessable('detail', 'detail carries exactly '.implode(', ', self::DETAIL_FIELDS).'.');
        }

        $detail = [];
        foreach (self::DETAIL_FIELDS as $field) {
            $value = $fields[$field];
            if (! is_int($value) || $value < 0 || $value > self::MAX_DETAIL_VALUE) {
                $this->unprocessable("detail.{$field}", "detail.{$field} must be an integer from 0 to ".self::MAX_DETAIL_VALUE.'.');
            }
            $detail[$field] = $value;
        }
        if ($detail['shortfallBytes'] < 1) {
            $this->unprocessable('detail.shortfallBytes', 'A refused write is short of capacity by at least one byte.');
        }

        return $detail;
    }

    /** @return array<string, int> */
    public function refusal(): array
    {
        return $this->refusal ?? throw new \LogicException('Not a refused write.');
    }

    public function reason(): string
    {
        return $this->discardReason ?? throw new \LogicException('Not a discard.');
    }

    private function unprocessable(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
