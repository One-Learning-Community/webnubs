<?php

namespace WebNubs\Laravel\Delivery\State;

/**
 * The whole-attempt learner-state store (STATE-008..018).
 *
 * A write returns its outcome only after it has committed (STATE-015). A store failure throws;
 * it never answers accepted for a write that did not commit.
 */
interface StateStore
{
    /** The stored canonical value, or null when nothing is stored. */
    public function read(StateScope $scope): ?string;

    /** Write one widget's canonical value, or refuse it whole against the attempt's capacity. */
    public function write(StateScope $scope, string $canonicalValue): WriteOutcome;

    /** Read the viewer's own record for the scope's learner and content (its widget id is ignored). */
    public function readHostRecord(StateScope $scope): ?string;

    /** Write the viewer's own record, or refuse it whole against the attempt's capacity. */
    public function writeHostRecord(StateScope $scope, string $canonicalValue): WriteOutcome;

    public function capacityBytes(): int;

    public function capacityProvenance(): string;

    /** The raw request body a state PUT may carry before it is refused undecoded. */
    public function maxRequestBytes(): int;
}
