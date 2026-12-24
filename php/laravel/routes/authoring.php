<?php

use Illuminate\Support\Facades\Route;
use WebNubs\Laravel\Registry\Http\AuthoringFileController;

/*
 * An installed widget's authoring files, registered when `webnubs.authoring.routes` is true.
 *
 * Every segment is an IDENTITY, never a path: a module id, a role from a closed set (the element
 * manifest is never served; the editor takes the custom-field tags from the install record), a
 * catalog locale or `-`, and the row's 16-hex digest. Who may read these is the host's:
 * `webnubs.authoring.middleware` runs first, so add the host's authentication to it.
 */
$authoring = (array) config('webnubs.authoring');

Route::middleware((array) $authoring['middleware'])
    ->get(trim((string) $authoring['prefix'], '/').'/{module}/{role}/{locale}/{digest}', AuthoringFileController::class)
    ->where([
        'module' => '[0-9]+',
        'role' => 'form-schema|catalog|migrations|authoring-module',
        'locale' => '-|[a-z]{2,3}(-[A-Za-z0-9]{1,8})*',
        'digest' => '[0-9a-f]{16}',
    ])
    ->name('webnubs.authoring.file');
