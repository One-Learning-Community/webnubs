<?php

namespace App\Grout\State;

use App\Models\ContentInstance;
use App\Models\LearnerState;
use App\Models\LearningEvent;
use App\Models\StateIncident;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * The whole-attempt learner-state store (STATE-008..018).
 *
 * A write for one widget computes the record the attempt would hold — every stored widget of
 * that (learner, content) pair, with this widget's value replaced — and measures it with
 * AttemptRecord. Over capacity, it is refused whole with `budget`: nothing written, nothing
 * shortened (STATE-014/-016/-017), and an incident recorded for the operator (STATE-018).
 * The outcome is returned only after the transaction has committed (STATE-015).
 */
final class StateStore
{
    public const MINIMUM_CAPACITY_BYTES = 4096;

    public function __construct(
        private readonly int $capacityBytes,
        private readonly string $capacityProvenance,
        private readonly int $maxRequestBytes,
    ) {
        if ($capacityBytes < self::MINIMUM_CAPACITY_BYTES) {
            throw new InvalidArgumentException(
                "A whole-attempt capacity of {$capacityBytes} bytes is below STATE-010's floor of ".
                self::MINIMUM_CAPACITY_BYTES.' bytes. A host must accept at least that much, so it '.
                'may not declare less. Raise grout.persistence.capacity_bytes.',
            );
        }
    }

    public function capacityBytes(): int
    {
        return $this->capacityBytes;
    }

    public function capacityProvenance(): string
    {
        return $this->capacityProvenance;
    }

    /** The raw request body a state PUT may carry before it is refused undecoded. */
    public function maxRequestBytes(): int
    {
        return $this->maxRequestBytes;
    }

    /** The stored canonical value, or null when nothing is stored. */
    public function read(StateScope $scope): ?string
    {
        $value = LearnerState::query()
            ->where('learner_key', $scope->learnerKey)
            ->where('content_instance_id', $scope->content->id)
            ->where('widget_id', $scope->widgetId)
            ->value('value');

        return $value === null ? null : AttemptRecord::encodeValue(AttemptRecord::decodeValue($value));
    }

    /**
     * Write one widget's canonical value, or refuse it whole.
     *
     * Serialised per attempt by a cache lock — the "equivalent" of a row lock that works on
     * SQLite, where lockForUpdate compiles to nothing — around a transaction whose rows are
     * also locked for update on drivers that honour it. The lock name hashes the learner key
     * so the raw key never reaches the cache table.
     *
     * An exception propagates unchanged; the HTTP layer turns it into a `transport` incident.
     */
    public function write(StateScope $scope, string $canonicalValue): WriteOutcome
    {
        $lock = Cache::lock('grout:attempt:'.hash('sha256', $scope->learnerKey.'|'.$scope->content->id), 10);

        return $lock->block(5, fn () => DB::transaction(function () use ($scope, $canonicalValue) {
            $rows = LearnerState::query()
                ->where('learner_key', $scope->learnerKey)
                ->where('content_instance_id', $scope->content->id)
                ->lockForUpdate()
                ->get(['widget_id', 'value']);

            // Re-canonicalised, so the measure does not depend on how a driver hands JSON
            // back (MySQL normalises JSON columns: spaces after separators, escapes).
            $record = [];
            foreach ($rows as $row) {
                $record[$row->widget_id] = AttemptRecord::encodeValue(AttemptRecord::decodeValue($row->value));
            }
            $record[$scope->widgetId] = $canonicalValue;

            $attemptBytes = AttemptRecord::recordBytes($record);

            if ($attemptBytes > $this->capacityBytes) {
                $detail = [
                    'attemptBytes' => $attemptBytes,
                    'capacityBytes' => $this->capacityBytes,
                    'capacityProvenance' => $this->capacityProvenance,
                    'overageBytes' => $attemptBytes - $this->capacityBytes,
                    'valueBytes' => strlen($canonicalValue),
                    'framingBytes' => AttemptRecord::framingBytes(array_keys($record)),
                ];
                $this->recordRefusal($scope, 'budget', $detail);

                return WriteOutcome::refused('budget', $detail);
            }

            LearnerState::updateOrCreate(
                [
                    'learner_key' => $scope->learnerKey,
                    'content_instance_id' => $scope->content->id,
                    'widget_id' => $scope->widgetId,
                ],
                ['value' => $canonicalValue],
            );

            return WriteOutcome::accepted();
        }));
    }

    /**
     * Record a widget-reported discard (STATE-007). The kind is forced here, so a client
     * reporting a discard can never file a `write_refused` incident.
     */
    public function recordDiscard(string $learnerKey, ContentInstance $content, string $widgetId, string $reason): void
    {
        StateIncident::create([
            'learner_key' => $learnerKey,
            'content_instance_id' => $content->id,
            'widget_id' => $widgetId,
            'kind' => StateIncident::DISCARDED,
            'code' => null,
            'reason' => $reason,
            'detail' => null,
        ]);
    }

    /**
     * Record a budget refusal the browser's viewer made and reported (STATE-018, F-57). The
     * viewer's allocator refuses an over-budget write before the adapter is called, so this
     * server never sees it; the report is the only way it reaches the operator. The kind and
     * code are forced here and the source is marked, so the operator page says a browser
     * reported it. `$detail` is the six numeric fields of the viewer's report, validated by the
     * request.
     *
     * @param  array<string, int>  $detail
     */
    public function recordClientRefusal(string $learnerKey, ContentInstance $content, string $widgetId, array $detail): void
    {
        StateIncident::create([
            'learner_key' => $learnerKey,
            'content_instance_id' => $content->id,
            'widget_id' => $widgetId,
            'kind' => StateIncident::WRITE_REFUSED,
            'source' => StateIncident::CLIENT_REPORTED,
            'code' => 'budget',
            'reason' => null,
            'detail' => $detail,
        ]);
    }

    /**
     * One learner's attempt at one content instance, for the operator page.
     *
     * The byte figures come from AttemptRecord, the same measure the write path refuses on,
     * so the total an operator reads is the total the store enforces.
     *
     * @return array{
     *     rows: list<array{widgetId: string, value: string, valueBytes: int}>,
     *     totalBytes: int,
     *     capacityBytes: int,
     *     capacityProvenance: string,
     *     events: Collection<int, LearningEvent>,
     *     incidents: Collection<int, StateIncident>,
     * }
     */
    public function attemptSummary(string $learnerKey, ContentInstance $content): array
    {
        $record = [];
        $rows = [];

        $stored = LearnerState::query()
            ->where('learner_key', $learnerKey)
            ->where('content_instance_id', $content->id)
            ->orderBy('widget_id')
            ->get(['widget_id', 'value']);

        foreach ($stored as $row) {
            $decoded = AttemptRecord::decodeValue($row->value);
            $canonical = AttemptRecord::encodeValue($decoded);
            $record[$row->widget_id] = $canonical;
            $rows[] = [
                'widgetId' => $row->widget_id,
                'value' => json_encode($decoded, AttemptRecord::FLAGS | JSON_PRETTY_PRINT),
                'valueBytes' => strlen($canonical),
            ];
        }

        return [
            'rows' => $rows,
            'totalBytes' => AttemptRecord::recordBytes($record),
            'capacityBytes' => $this->capacityBytes,
            'capacityProvenance' => $this->capacityProvenance,
            'events' => LearningEvent::query()
                ->where('learner_key', $learnerKey)
                ->where('content_instance_id', $content->id)
                ->orderByDesc('id')
                ->limit(50)
                ->get(),
            'incidents' => StateIncident::query()
                ->where('learner_key', $learnerKey)
                ->where('content_instance_id', $content->id)
                ->orderByDesc('id')
                ->limit(50)
                ->get(),
        ];
    }

    /**
     * Record a refused write where an operator can retrieve it (STATE-018).
     *
     * @param  array<string, mixed>  $detail
     */
    public function recordRefusal(StateScope $scope, string $code, array $detail): void
    {
        StateIncident::create([
            'learner_key' => $scope->learnerKey,
            'content_instance_id' => $scope->content->id,
            'widget_id' => $scope->widgetId,
            'kind' => StateIncident::WRITE_REFUSED,
            'code' => $code,
            'detail' => $detail,
        ]);
    }
}
