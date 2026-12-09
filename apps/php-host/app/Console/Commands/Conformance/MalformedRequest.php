<?php

namespace App\Console\Commands\Conformance;

use InvalidArgumentException;

/**
 * A request the tier's wire format does not allow (an unknown `ask`, a missing member).
 *
 * Thrown only by an adapter's own parsing, never by a host service, and turned by
 * AdapterCommand into a non-zero exit with the message on stderr: a request the adapter cannot
 * read is a broken exchange, not the host answering.
 */
final class MalformedRequest extends InvalidArgumentException {}
