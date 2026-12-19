<?php

namespace WebNubs\Laravel\Delivery\State;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Incidents\IncidentLog;
use WebNubs\Laravel\Delivery\Models\HostRecord;
use WebNubs\Laravel\Delivery\Models\LearnerState;

/**
 * A write for one widget computes the record the attempt would hold (every stored widget of that
 * learner and content, with this widget's value replaced) and measures it with AttemptRecord.
 * Over capacity, it is refused whole with `budget`: nothing written, nothing shortened
 * (STATE-014/-016/-017), and an incident recorded for the operator (STATE-018). The outcome is
 * returned only after the transaction has committed (STATE-015).
 */
final class EloquentStateStore implements StateStore
{
    public const MINIMUM_CAPACITY_BYTES = 4096;

    public function __construct(
        private readonly int $capacityBytes,
        private readonly string $capacityProvenance,
        private readonly int $maxRequestBytes,
        private readonly IncidentLog $incidents,
    ) {
        if ($capacityBytes < self::MINIMUM_CAPACITY_BYTES) {
            throw new InvalidArgumentException(
                "A whole-attempt capacity of {$capacityBytes} bytes is below STATE-010's floor of ".
                self::MINIMUM_CAPACITY_BYTES.' bytes. A host must accept at least that much, so it '.
                'may not declare less. Raise webnubs.delivery.capacity_bytes.',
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

    public function maxRequestBytes(): int
    {
        return $this->maxRequestBytes;
    }

    public function read(StateScope $scope): ?string
    {
        $value = LearnerState::query()
            ->where('learner_key', $scope->learnerKey)
            ->where('content_id', $scope->contentId)
            ->where('widget_id', $scope->widgetId)
            ->value('value');

        return $value === null ? null : AttemptRecord::encodeValue(AttemptRecord::decodeValue($value));
    }

    /**
     * One widget's write, measured against the whole attempt: every widget's state and the
     * viewer's own record. See underLock for how concurrent writes are serialised.
     */
    public function write(StateScope $scope, string $canonicalValue): WriteOutcome
    {
        return $this->underLock($scope, function () use ($scope, $canonicalValue) {
            [$record, $host] = $this->attempt($scope);
            $record[$scope->widgetId] = $canonicalValue;

            $refused = $this->refusal($scope, AttemptRecord::attemptBytes($record, $host), $canonicalValue, [...array_keys($record), ...($host === null ? [] : ['host'])]);
            if ($refused !== null) {
                return $refused;
            }

            LearnerState::updateOrCreate(
                [
                    'learner_key' => $scope->learnerKey,
                    'content_id' => $scope->contentId,
                    'widget_id' => $scope->widgetId,
                ],
                ['value' => $canonicalValue],
            );

            return WriteOutcome::accepted();
        });
    }

    public function readHostRecord(StateScope $scope): ?string
    {
        $value = HostRecord::query()
            ->where('learner_key', $scope->learnerKey)
            ->where('content_id', $scope->contentId)
            ->value('value');

        return $value === null ? null : AttemptRecord::encodeValue(AttemptRecord::decodeValue($value));
    }

    /**
     * The viewer's record is measured beside every widget's state, in the same attempt and under
     * the same lock, so the two can never be admitted against different totals.
     */
    public function writeHostRecord(StateScope $scope, string $canonicalValue): WriteOutcome
    {
        return $this->underLock($scope, function () use ($scope, $canonicalValue) {
            [$record] = $this->attempt($scope);

            $refused = $this->refusal($scope, AttemptRecord::attemptBytes($record, $canonicalValue), $canonicalValue, [...array_keys($record), 'host']);
            if ($refused !== null) {
                return $refused;
            }

            HostRecord::updateOrCreate(
                ['learner_key' => $scope->learnerKey, 'content_id' => $scope->contentId],
                ['value' => $canonicalValue],
            );

            return WriteOutcome::accepted();
        });
    }

    /**
     * Serialised per attempt by a cache lock (the "equivalent" of a row lock that works on SQLite,
     * where lockForUpdate compiles to nothing) around a transaction whose rows are also locked for
     * update on drivers that honour it. The lock name hashes the learner key so the raw key never
     * reaches the cache table. An exception propagates unchanged.
     */
    private function underLock(StateScope $scope, callable $work): WriteOutcome
    {
        $lock = Cache::lock('webnubs:attempt:'.hash('sha256', $scope->learnerKey.'|'.$scope->contentId), 10);

        return $lock->block(5, fn () => DB::transaction($work));
    }

    /**
     * Everything the attempt holds now: each widget's canonical value, and the viewer's record.
     *
     * Re-canonicalised, so the measure does not depend on how a driver hands JSON back (MySQL
     * normalises JSON columns: spaces after separators, escapes).
     *
     * @return array{0: array<string, string>, 1: ?string}
     */
    private function attempt(StateScope $scope): array
    {
        $rows = LearnerState::query()
            ->where('learner_key', $scope->learnerKey)
            ->where('content_id', $scope->contentId)
            ->lockForUpdate()
            ->get(['widget_id', 'value']);

        $record = [];
        foreach ($rows as $row) {
            $record[$row->widget_id] = AttemptRecord::encodeValue(AttemptRecord::decodeValue($row->value));
        }

        $host = HostRecord::query()
            ->where('learner_key', $scope->learnerKey)
            ->where('content_id', $scope->contentId)
            ->lockForUpdate()
            ->value('value');

        return [$record, $host === null ? null : AttemptRecord::encodeValue(AttemptRecord::decodeValue($host))];
    }

    /** @param  list<string|int>  $keys */
    private function refusal(StateScope $scope, int $attemptBytes, string $canonicalValue, array $keys): ?WriteOutcome
    {
        if ($attemptBytes <= $this->capacityBytes) {
            return null;
        }

        $detail = [
            'attemptBytes' => $attemptBytes,
            'capacityBytes' => $this->capacityBytes,
            'capacityProvenance' => $this->capacityProvenance,
            'overageBytes' => $attemptBytes - $this->capacityBytes,
            'valueBytes' => strlen($canonicalValue),
            'framingBytes' => AttemptRecord::framingBytes($keys),
        ];
        $this->incidents->recordRefusal($scope, 'budget', $detail);

        return WriteOutcome::refused('budget', $detail);
    }
}
