<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * `video-file-demo`: a video file this host serves itself (a twelve-second test pattern with a
 * tone, made with ffmpeg for this repository), with caption files in two languages, a poster
 * and a transcript, all carried in the one asset (FORM-064). One intermission, at five
 * seconds. It touches only its own row:
 *
 *     php artisan db:seed --class=VideoFileDemoSeeder
 *
 * Needs @webnubs/widget-video with the `file` service, and @webnubs/widget-true-false.
 */
class VideoFileDemoSeeder extends Seeder
{
    public const VIDEO = 'demo-media/counting.mp4';

    public const CAPTIONS_EN = 'demo-media/counting.en.vtt';

    public const CAPTIONS_ES = 'demo-media/counting.es.vtt';

    public const TRANSCRIPT = "A test pattern with a counter, for twelve seconds. A steady tone plays.\n\nNobody speaks.";

    public function run(): void
    {
        // This host's own addresses, written with https because an asset's addresses must be.
        $video = secure_url(self::VIDEO);

        ContentInstance::updateOrCreate(['public_id' => 'video-file-demo'], [
            'title' => 'A video file, with captions and a check-in',
            'schema_version' => 1,
            'metadata' => (object) [
                'assets' => [(object) [
                    'source' => $video,
                    'title' => 'Test pattern with a counter',
                    'author' => 'WebNubs contributors',
                    'license' => 'Apache-2.0',
                ]],
            ],
            'widgets' => [
                [
                    'widgetId' => 'counting-video',
                    'module' => 'widgets/webnubs-widget-video.js',
                    'configVersion' => 2,
                    'config' => [
                        'provider' => 'file',
                        'video' => [
                            'src' => $video,
                            'tracks' => [
                                ['src' => secure_url(self::CAPTIONS_EN), 'lang' => 'en', 'label' => 'English'],
                                ['src' => secure_url(self::CAPTIONS_ES), 'lang' => 'es', 'label' => 'Español', 'kind' => 'subtitles'],
                            ],
                            'poster' => secure_url('/placeholder/640x360'),
                            'transcript' => self::TRANSCRIPT,
                        ],
                        'title' => 'Test pattern with a counter',
                        'intermissions' => [
                            ['at' => 5, 'slot' => 'check'],
                        ],
                    ],
                    'slots' => [
                        ['slotId' => 'check', 'childWidgetId' => 'video-file-true-false', 'label' => 'A quick check'],
                    ],
                    'aggregationPolicy' => 'mean',
                    'unattemptedChildPolicy' => 'count-as-zero',
                    'gates' => [],
                ],
                [
                    'widgetId' => 'video-file-true-false',
                    'module' => 'widgets/webnubs-widget-true-false.js',
                    'configVersion' => 2,
                    'config' => [
                        'statement' => 'The video shows a test pattern.',
                        'answer' => 'true',
                    ],
                ],
            ],
        ]);
    }
}
