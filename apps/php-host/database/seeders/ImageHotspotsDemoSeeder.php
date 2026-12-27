<?php

namespace Database\Seeders;

use App\Models\ContentInstance;
use Illuminate\Database\Seeder;

/**
 * One image hotspots demo: the widget's own example drawing, served by this host from
 * public/demo-media, with the attribution record an asset reference needs (ENVELOPE-030).
 *
 * The address is this host's own, written with https because an asset reference must be
 * (FORM-024). A host with a real asset store would name that instead.
 */
class ImageHotspotsDemoSeeder extends Seeder
{
    public const IMAGE = 'demo-media/sailing-boat.svg';

    public function run(): void
    {
        $image = secure_url(self::IMAGE);

        ContentInstance::updateOrCreate(['public_id' => 'image-hotspots-demo'], [
            'title' => 'Parts of a sailing boat',
            'schema_version' => 1,
            'metadata' => (object) [
                'assets' => [(object) [
                    'source' => $image,
                    'title' => 'A sailing boat seen from the side',
                    'author' => 'WebNubs contributors',
                    'license' => 'Apache-2.0',
                ]],
            ],
            'widgets' => [
                [
                    'widgetId' => 'boat-parts',
                    'module' => 'widgets/webnubs-widget-image-hotspots.js',
                    'configVersion' => 1,
                    'config' => [
                        'image' => [
                            'src' => $image,
                            'alt' => 'A sailing boat seen from the side: a tall mast with a large white sail behind it and a smaller yellow sail in front, a red hull, and below the waterline a keel in the middle and a rudder at the back.',
                        ],
                        'look' => 'targets',
                        'regions' => [
                            [
                                'title' => 'Mainsail',
                                'text' => 'The **largest** sail, set behind the mast. It does most of the work when the wind is from the side or behind.',
                                'placement' => ['x' => 51, 'y' => 15, 'width' => 29.5, 'height' => 49, 'rounding' => 0],
                            ],
                            [
                                'title' => 'Jib',
                                'text' => 'The smaller sail in front of the mast. It helps the boat point *closer to the wind*.',
                                'placement' => ['x' => 27.5, 'y' => 20, 'width' => 21.5, 'height' => 44, 'rounding' => 0],
                            ],
                            [
                                'title' => 'Hull',
                                'text' => 'The body of the boat. Its shape decides how fast the boat is and how steadily it sits in the water.',
                                'placement' => ['x' => 21, 'y' => 66.5, 'width' => 60.5, 'height' => 14, 'rounding' => 20],
                            ],
                            [
                                'title' => 'Keel',
                                'text' => "A weighted fin under the hull. It does two jobs:\n\n- it stops the boat sliding sideways;\n- its weight pulls the boat upright when the wind leans on the sails.",
                                'placement' => ['x' => 45.5, 'y' => 79, 'width' => 10.5, 'height' => 15.5, 'rounding' => 50],
                            ],
                            [
                                'title' => 'Rudder',
                                'text' => 'A blade at the back that steers. Turning it pushes the stern one way, so the bow goes the other.',
                                'placement' => ['x' => 26.5, 'y' => 79, 'width' => 9, 'height' => 12.5, 'rounding' => 50],
                            ],
                        ],
                    ],
                ],
            ],
        ]);
    }
}
