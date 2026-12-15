<?php

namespace WebNubs\Laravel\Registry;

use RuntimeException;

/** An uninstall that names nothing installed, or that would leave the widget without a current version. Nothing was removed. */
final class UninstallRefused extends RuntimeException {}
