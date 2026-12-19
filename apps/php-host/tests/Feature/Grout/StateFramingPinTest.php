<?php

namespace Tests\Feature\Grout;

use Illuminate\Support\Facades\Process;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\State\AttemptRecord;

/**
 * The server's framing equals the browser adapter's `hostBookkeepingBytes`, byte for byte.
 *
 * WHY `node` RUNS THE REAL `adapter.js` HERE, RATHER THAN BOTH SIDES ASSERTING AGAINST A
 * SHARED FIXTURE: `php artisan test` is this host's Done gate, and this way it catches drift
 * in EITHER implementation. With a fixture, drift on the JS side would be caught only by a
 * second runner that nothing obliges anyone to run. `node` is already a prerequisite of this
 * host (`grout:studio` and the nub's own tests), so this adds no dependency. The test never
 * skips: a skipped pin is a silently lost pin.
 */
class StateFramingPinTest extends TestCase
{
    private const SCRIPT = <<<'JS'
        import { pathToFileURL } from 'node:url';
        const { createGroutHostAdapter } = await import(pathToFileURL(process.argv[1]).href);
        const adapter = createGroutHostAdapter({
          stateUrl: '/grout/state',
          eventsUrl: '/grout/events',
          csrfToken: 'pin',
          contentInstanceId: 'pin',
          capacityBytes: 65536,
          capacityProvenance: 'grout-host-database',
          fetchImpl: () => { throw new Error('the pin makes no requests'); },
        });
        const sets = JSON.parse(process.argv[2]);
        const entries = (ids) => ids.map((id) => ({ widgetId: id, bytes: 7 }));
        process.stdout.write(JSON.stringify({
          plain: sets.map((ids) => adapter.hostBookkeepingBytes(entries(ids))),
          withRecord: sets.map((ids) => adapter.hostBookkeepingBytes(entries(ids), { hostRecord: true })),
        }));
        JS;

    #[Test]
    public function the_server_framing_equals_the_adapters_host_bookkeeping_bytes(): void
    {
        $sets = [
            [],
            ['estimation-seconds-per-day', 'estimation-earth-circumference'],
            ['photosynthesis-inputs'],
            [
                'quote"d',
                'back\\slash',
                'sl/ash',
                'é中😀',
                "line\u{2028}sep",
                "para\u{2029}sep",
                "ctl\u{0001}",
                '<tag>&amp;',
            ],
        ];

        $result = Process::run([
            'node', '--input-type=module', '-e', self::SCRIPT,
            dirname(base_path(), 2).'/packages/player/src/adapter.js',
            json_encode($sets, JSON_THROW_ON_ERROR),
        ]);

        $this->assertSame(0, $result->exitCode(), "node could not run packages/player/src/adapter.js. node is already a prerequisite of this host (grout:studio builds with it), so this is a failure, not a skip.\n".$result->errorOutput());

        $client = json_decode($result->output(), true, flags: JSON_THROW_ON_ERROR);
        $server = array_map(fn (array $ids) => AttemptRecord::framingBytes($ids), $sets);

        $this->assertSame($server, $client['plain']);

        // The viewer's own record, counted as the server counts it when it admits a write: values
        // of no bytes leave attemptBytes as nothing but its framing.
        $serverWithRecord = array_map(fn (array $ids) => AttemptRecord::attemptBytes(array_fill_keys($ids, ''), ''), $sets);
        $this->assertSame($serverWithRecord, $client['withRecord']);
        $this->assertGreaterThan($server[1], $serverWithRecord[1]);
        // Sanity on the hostile set: the pin would be vacuous if both sides said 2.
        $this->assertGreaterThan(80, $server[3]);
    }
}
