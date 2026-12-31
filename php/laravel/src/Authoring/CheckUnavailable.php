<?php

namespace WebNubs\Laravel\Authoring;

use RuntimeException;

/**
 * A document could not be checked, because a widget's installed form schema is missing, damaged or
 * no longer what was installed. Nothing is known about the document, so nothing should be saved.
 */
final class CheckUnavailable extends RuntimeException {}
