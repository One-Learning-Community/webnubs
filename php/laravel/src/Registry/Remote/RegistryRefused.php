<?php

namespace WebNubs\Laravel\Registry\Remote;

use WebNubs\Laravel\Registry\InstallRefused;

/**
 * A registry install the package will not do, in one readable line. It never carries a stack
 * trace, a token or a URL with credentials, so a host can show its message as it is.
 */
final class RegistryRefused extends InstallRefused {}
