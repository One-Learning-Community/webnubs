<?php

namespace WebNubs\Laravel\Delivery\Http;

use Illuminate\Http\Request;
use stdClass;
use WebNubs\Laravel\Delivery\Incidents\IncidentLog;

/**
 * One client-reported incident. Exactly two shapes are accepted:
 *
 *  - a widget-reported discard (STATE-007): `{contentInstanceId, widgetId, reason}`. No `kind`
 *    member. Nothing else is read: the kind is forced to `discarded` by the log;
 *  - a write the browser's viewer refused for budget (STATE-018, F-57):
 *    `{contentInstanceId, widgetId, kind: "write_refused", code: "budget", detail}`, with no other
 *    member, where `detail` is exactly the six numeric fields of the viewer's allocator report,
 *    each a non-negative integer no larger than MAX_DETAIL_VALUE and `shortfallBytes` at least 1.
 *    The log records it with source `client-reported`.
 *
 * `widgetId` is checked against the envelope. The learner always comes from the token. Any other
 * kind, any other code and any other member of a refusal is unprocessable, so a client cannot file
 * under another learner, invent a kind, or claim a refusal the server observed.
 */
final class IncidentIntake
{
    public const MAX_BODY_BYTES = 4096;

    public const MAX_REASON_CHARACTERS = 200;

    /** The six fields of the viewer's allocator report a refusal carries, and nothing else. */
    public const DETAIL_FIELDS = ['bytes', 'attemptTotalBytes', 'shortfallBytes', 'capacityBytes', 'committedBytes', 'hostBookkeepingBytes'];

    /** No byte count a browser reports is believed above this. */
    public const MAX_DETAIL_VALUE = 2147483647;

    private const REFUSAL_MEMBERS = ['code', 'contentInstanceId', 'detail', 'kind', 'widgetId'];

    public function __construct(private readonly LearnerScope $scopes, private readonly IncidentLog $incidents) {}

    public function accept(Request $request): void
    {
        if (strlen($request->getContent()) > self::MAX_BODY_BYTES) {
            throw Refusal::tooLarge();
        }

        $body = $this->scopes->body($request);

        $widgetId = $body->widgetId ?? null;
        if (! is_string($body->contentInstanceId ?? null) || ! is_string($widgetId)) {
            throw Refusal::unprocessable('widgetId', 'contentInstanceId and widgetId must be strings.');
        }

        ['learnerKey' => $learner, 'content' => $content] = $this->scopes->forBody($request);
        if (! $content->hasWidget($widgetId)) {
            throw Refusal::notFound();
        }

        if (property_exists($body, 'kind')) {
            $this->incidents->recordClientRefusal($learner, $content->id, $widgetId, $this->refusalDetail($body));

            return;
        }

        $reason = $body->reason ?? null;
        if (! is_string($reason) || mb_strlen($reason) > self::MAX_REASON_CHARACTERS) {
            throw Refusal::unprocessable('reason', 'reason must be a string of at most '.self::MAX_REASON_CHARACTERS.' characters.');
        }

        $this->incidents->recordDiscard($learner, $content->id, $widgetId, $reason);
    }

    /** @return array<string, int> the refusal's validated numeric detail */
    private function refusalDetail(stdClass $body): array
    {
        $members = array_keys(get_object_vars($body));
        sort($members);
        if ($members !== self::REFUSAL_MEMBERS) {
            throw Refusal::unprocessable('body', 'A refused write carries exactly contentInstanceId, widgetId, kind, code and detail.');
        }
        if ($body->kind !== 'write_refused') {
            throw Refusal::unprocessable('kind', 'The only kind a client may report is write_refused.');
        }
        if ($body->code !== 'budget') {
            throw Refusal::unprocessable('code', 'The only refusal a client may report is budget.');
        }
        if (! $body->detail instanceof stdClass) {
            throw Refusal::unprocessable('detail', 'detail must be a JSON object.');
        }

        $fields = get_object_vars($body->detail);
        if (array_diff(array_keys($fields), self::DETAIL_FIELDS) !== [] || count($fields) !== count(self::DETAIL_FIELDS)) {
            throw Refusal::unprocessable('detail', 'detail carries exactly '.implode(', ', self::DETAIL_FIELDS).'.');
        }

        $detail = [];
        foreach (self::DETAIL_FIELDS as $field) {
            $value = $fields[$field];
            if (! is_int($value) || $value < 0 || $value > self::MAX_DETAIL_VALUE) {
                throw Refusal::unprocessable("detail.{$field}", "detail.{$field} must be an integer from 0 to ".self::MAX_DETAIL_VALUE.'.');
            }
            $detail[$field] = $value;
        }
        if ($detail['shortfallBytes'] < 1) {
            throw Refusal::unprocessable('detail.shortfallBytes', 'A refused write is short of capacity by at least one byte.');
        }

        return $detail;
    }
}
