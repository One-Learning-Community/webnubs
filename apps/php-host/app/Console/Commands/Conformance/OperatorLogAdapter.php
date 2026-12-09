<?php

namespace App\Console\Commands\Conformance;

use App\Grout\State\StateStore;
use App\Models\ContentInstance;
use App\Models\StateIncident;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use stdClass;

/**
 * The tier's `operatorLog` command (D-04, STATE-018): what an operator can retrieve afterwards.
 *
 * It reads the operator page's own data source. The operator page shows one learner's attempt
 * through StateStore::attemptSummary; this command asks attemptSummary the same question for
 * every learner holding an incident on a conformance instance, and translates each incident it
 * returns into the tier's `{kind, detail}` record:
 *
 *   write_refused (STATE-018)  -> state-write-failed
 *   discarded     (STATE-007)  -> state-discard
 *
 * A write the browser's viewer refused and reported (source `client-reported`) is a
 * `state-write-failed` record too, and its detail says a browser reported it.
 *
 * Only conformance instances are read, so no incident on real content is ever returned, and
 * `detail` is a sentence built from the host's own fields (widget id, code, reason), never
 * learner data.
 *
 * Request: {"want": ["state-discard", "state-write-failed"]}. Only wanted kinds are returned.
 */
#[Signature('grout:conformance:operator-log')]
#[Description('Conformance adapter: the operator log (state incidents on conformance content), as tier records')]
class OperatorLogAdapter extends AdapterCommand
{
    private const KINDS = [
        StateIncident::WRITE_REFUSED => 'state-write-failed',
        StateIncident::DISCARDED => 'state-discard',
    ];

    protected function answer(stdClass $request): array
    {
        $want = $request->want ?? null;
        if (! is_array($want) || array_filter($want, fn (mixed $k) => ! is_string($k)) !== []) {
            throw new MalformedRequest('"want" must be an array of record kinds.');
        }

        $store = $this->laravel->make(StateStore::class);

        $pairs = StateIncident::query()
            ->whereIn('content_instance_id', ContentInstance::query()->where('conformance', true)->select('id'))
            ->select(['learner_key', 'content_instance_id'])
            ->distinct()
            ->orderBy('content_instance_id')
            ->orderBy('learner_key')
            ->get();

        $contents = ContentInstance::query()->where('conformance', true)->get()->keyBy('id');

        $records = [];
        foreach ($pairs as $pair) {
            $content = $contents->get($pair->content_instance_id);
            foreach ($store->attemptSummary($pair->learner_key, $content)['incidents']->sortBy('id') as $incident) {
                $kind = self::KINDS[$incident->kind] ?? null;
                if ($kind === null || ! in_array($kind, $want, true)) {
                    continue;
                }
                $records[] = ['kind' => $kind, 'detail' => self::detail($incident, $content)];
            }
        }

        return ['outcome' => 'records', 'records' => $records];
    }

    private static function detail(StateIncident $incident, ContentInstance $content): string
    {
        $where = "widget \"{$incident->widget_id}\" on content \"{$content->public_id}\"";

        if ($incident->kind !== StateIncident::WRITE_REFUSED) {
            return "The widget reported discarding learner state for {$where}, reason \"{$incident->reason}\", at {$incident->created_at}.";
        }

        return $incident->source === StateIncident::CLIENT_REPORTED
            ? "A learner-state write for {$where} was refused with code \"{$incident->code}\" by the viewer in the learner's browser (client-reported) at {$incident->created_at}."
            : "A learner-state write for {$where} was refused with code \"{$incident->code}\" by this server at {$incident->created_at}.";
    }
}
