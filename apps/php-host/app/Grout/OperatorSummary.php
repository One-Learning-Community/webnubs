<?php

namespace App\Grout;

use Illuminate\Support\Collection;
use WebNubs\Laravel\Delivery\Incidents\IncidentLog;
use WebNubs\Laravel\Delivery\Models\HostRecord;
use WebNubs\Laravel\Delivery\Models\LearnerState;
use WebNubs\Laravel\Delivery\Models\LearningEvent;
use WebNubs\Laravel\Delivery\Models\PlacementResult;
use WebNubs\Laravel\Delivery\Models\StateIncident;
use WebNubs\Laravel\Delivery\State\AttemptRecord;
use WebNubs\Laravel\Delivery\State\StateStore;

/**
 * What the operator page shows of one learner's attempt at one content id: each stored widget
 * value, the whole-attempt total, the last fifty events and the incidents.
 *
 * The capacity is the package's StateStore's and the incidents are its IncidentLog's. The package
 * offers no read of every widget's value or of the event log (the learner endpoints read one
 * widget at a time), so those two come from its models. The byte figures are AttemptRecord's, the
 * same measure the write path refuses on, so the total an operator reads is the total the store
 * enforces.
 */
final readonly class OperatorSummary
{
    public function __construct(private StateStore $store, private IncidentLog $incidents) {}

    /**
     * @return array{
     *     rows: list<array{widgetId: string, value: string, valueBytes: int}>,
     *     totalBytes: int,
     *     capacityBytes: int,
     *     capacityProvenance: string,
     *     events: Collection<int, LearningEvent>,
     *     incidents: Collection<int, StateIncident>,
     * }
     */
    public function for(string $learnerKey, string $contentId): array
    {
        $record = [];
        $rows = [];

        $stored = LearnerState::query()
            ->where('learner_key', $learnerKey)
            ->where('content_id', $contentId)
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

        // The viewer's own record of what it observed: counted in the same attempt, never a row.
        $hostValue = HostRecord::query()
            ->where('learner_key', $learnerKey)
            ->where('content_id', $contentId)
            ->value('value');
        $host = $hostValue === null ? null : AttemptRecord::encodeValue(AttemptRecord::decodeValue($hostValue));

        return [
            'rows' => $rows,
            'hostRecordBytes' => $host === null ? null : strlen($host),
            'totalBytes' => AttemptRecord::attemptBytes($record, $host),
            // What the viewer's onResult reported for each placed entry, keyed by widget id.
            'results' => PlacementResult::query()
                ->where('learner_key', $learnerKey)
                ->where('content_id', $contentId)
                ->get()
                ->keyBy('widget_id'),
            'capacityBytes' => $this->store->capacityBytes(),
            'capacityProvenance' => $this->store->capacityProvenance(),
            'events' => LearningEvent::query()
                ->where('learner_key', $learnerKey)
                ->where('content_id', $contentId)
                ->orderByDesc('id')
                ->limit(50)
                ->get(),
            'incidents' => $this->incidents->forLearner($learnerKey, $contentId),
        ];
    }
}
