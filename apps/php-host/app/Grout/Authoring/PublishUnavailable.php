<?php

namespace App\Grout\Authoring;

use RuntimeException;

/**
 * A publish's gates could not run: the server-side content check failed (ContentCheckFailed),
 * or the form schema's bytes no longer match their install record. Nothing was written. The
 * original exception is the previous one.
 *
 * Distinct from a fault in the write itself, which EntryPublisher lets propagate unchanged, so
 * the author page answers 503 for the first and the framework's 5xx for the second, exactly as
 * it did before the publish was extracted.
 */
final class PublishUnavailable extends RuntimeException {}
