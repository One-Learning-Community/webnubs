<?php

namespace App\Grout\Authoring;

use RuntimeException;

/**
 * The server-side content check could not produce a verdict: node timed out, exited non-zero,
 * printed something that is not the expected shape, or had nothing to run. The save it guarded
 * writes nothing (fail closed).
 */
final class ContentCheckFailed extends RuntimeException {}
