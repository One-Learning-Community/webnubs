<?php

namespace WebNubs\Laravel\Delivery\Prebuilt;

use WebNubs\Laravel\Registry\InstallRefused;

/**
 * A prebuilt set, or a module checked against one, was refused. It is an InstallRefused so the
 * widget installer and the commands handle every refusal one way.
 */
class PrebuiltSetRefused extends InstallRefused {}
