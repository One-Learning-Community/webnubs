<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * One audio demo: the widget's own example recording, served by this host from
 * public/demo-media, with the attribution record an asset reference needs (ENVELOPE-030).
 *
 * The address is this host's own, written with https because an asset reference must be
 * (FORM-024). A host with a real asset store would name that instead.
 */
class AudioDemoSeeder extends Seeder
{
    public const AUDIO = 'demo-media/three-notes.wav';

    public function run(): void
    {
        $audio = secure_url(self::AUDIO);

        ContentInstance::updateOrCreate(['public_id' => 'audio-demo'], [
            'title' => 'Listen: three notes',
            'schema_version' => 1,
            'metadata' => (object) [
                'assets' => [(object) [
                    'source' => $audio,
                    'title' => 'Three notes',
                    'author' => 'WebNubs contributors',
                    'license' => 'Apache-2.0',
                ]],
            ],
            'widgets' => [
                [
                    'widgetId' => 'three-notes',
                    'module' => 'widgets/webnubs-widget-audio.js',
                    'configVersion' => 1,
                    'config' => [
                        'audio' => [
                            'src' => $audio,
                            'transcript' => "Three notes played one after another, each for two seconds:\n\n1. a **low** note (C);\n2. a middle note (E);\n3. a high note (G).\n\nNobody speaks.",
                        ],
                        'title' => 'Three notes',
                    ],
                ],
            ],
        ]);
    }
}
