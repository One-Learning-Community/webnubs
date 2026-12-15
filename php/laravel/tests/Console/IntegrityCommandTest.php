<?php

namespace Tests\Console;

use Illuminate\Support\Facades\Artisan;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Console\Output\BufferedOutput;
use Symfony\Component\Console\Output\ConsoleOutputInterface;
use Symfony\Component\Console\Output\ConsoleSectionOutput;
use Symfony\Component\Console\Output\OutputInterface;
use Tests\PackageTestCase;
use Tests\Registry\InstallsDistributions;
use WebNubs\Laravel\Integrity\Integrity;

final class IntegrityCommandTest extends PackageTestCase
{
    use InstallsDistributions;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    /**
     * Runs the command with the output stream and the error stream kept apart, as a terminal keeps
     * them, so a test can tell what `$(...)` would capture from what only a person would see.
     *
     * @return array{0: int, 1: string, 2: string} the exit code, stdout and stderr
     */
    private function printIntegrity(string $file): array
    {
        $out = new class extends BufferedOutput implements ConsoleOutputInterface
        {
            private OutputInterface $errors;

            public function __construct()
            {
                parent::__construct();
                $this->errors = new BufferedOutput;
            }

            public function getErrorOutput(): OutputInterface
            {
                return $this->errors;
            }

            public function setErrorOutput(OutputInterface $error): void
            {
                $this->errors = $error;
            }

            public function section(): ConsoleSectionOutput
            {
                throw new \LogicException('Sections are not used here.');
            }
        };

        $code = Artisan::call('webnubs:integrity', ['file' => $file], $out);

        return [$code, $out->fetch(), $out->getErrorOutput()->fetch()];
    }

    #[Test]
    public function it_prints_the_sha512_of_a_file_in_npms_form_and_nothing_else(): void
    {
        $file = "{$this->base}/w.tgz";
        file_put_contents($file, 'some tarball bytes');

        [$code, $stdout, $stderr] = $this->printIntegrity($file);

        $this->assertSame(0, $code);
        $this->assertSame('sha512-'.base64_encode(hash('sha512', 'some tarball bytes', true))."\n", $stdout);
        $this->assertSame('', $stderr);
    }

    #[Test]
    public function the_value_it_prints_is_one_the_package_accepts_for_that_file(): void
    {
        $file = "{$this->base}/w.tgz";
        file_put_contents($file, random_bytes(2048));

        [, $stdout] = $this->printIntegrity($file);

        $this->assertTrue(Integrity::parse(trim($stdout))->matchesFile($file));
    }

    #[Test]
    public function a_file_that_is_not_there_is_refused_on_the_error_stream_and_prints_no_value(): void
    {
        [$code, $stdout, $stderr] = $this->printIntegrity("{$this->base}/nope.tgz");

        $this->assertSame(1, $code);
        $this->assertSame('', $stdout);
        $this->assertStringContainsString('No file', $stderr);
    }

    #[Test]
    public function a_directory_is_refused(): void
    {
        [$code, $stdout, $stderr] = $this->printIntegrity($this->base);

        $this->assertSame(1, $code);
        $this->assertSame('', $stdout);
        $this->assertStringContainsString('directory', $stderr);
    }

    #[Test]
    public function a_path_with_a_scheme_is_refused(): void
    {
        foreach (['phar:///x.tgz', 'data://text/plain,abc', "x\0y.tgz"] as $path) {
            [$code, $stdout, $stderr] = $this->printIntegrity($path);

            $this->assertSame(1, $code, $path);
            $this->assertSame('', $stdout, $path);
            $this->assertStringContainsString('plain', $stderr, $path);
        }
    }

    #[Test]
    public function a_file_that_cannot_be_read_is_refused(): void
    {
        if (function_exists('posix_geteuid') && posix_geteuid() === 0) {
            $this->markTestSkipped('A file mode does not stop root from reading.');
        }

        $file = "{$this->base}/locked.tgz";
        file_put_contents($file, 'x');
        chmod($file, 0000);

        try {
            [$code, $stdout, $stderr] = $this->printIntegrity($file);
        } finally {
            chmod($file, 0600);
        }

        $this->assertSame(1, $code);
        $this->assertSame('', $stdout);
        $this->assertStringContainsString('Could not read', $stderr);
    }

    #[Test]
    public function the_refusals_that_ask_for_an_integrity_value_name_this_command(): void
    {
        foreach (['webnubs:install', 'webnubs:runtime', 'webnubs:player'] as $command) {
            Artisan::call($command, ['--archive' => "{$this->base}/x.tgz"]);

            $this->assertStringContainsString('webnubs:integrity', Artisan::output(), $command);
        }
    }
}
