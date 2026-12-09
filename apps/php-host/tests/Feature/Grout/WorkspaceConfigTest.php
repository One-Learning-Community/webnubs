<?php

namespace Tests\Feature\Grout;

use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class WorkspaceConfigTest extends TestCase
{
    /**
     * `grout:runtime` refuses a workspace without pnpm-workspace.yaml, so that file is the
     * property pinned here rather than the expression that computes the default.
     */
    #[Test]
    public function the_default_workspace_is_the_repository_root(): void
    {
        $name = 'GROUT_WORKSPACE';
        $saved = [
            'getenv' => getenv($name),
            'env' => array_key_exists($name, $_ENV) ? $_ENV[$name] : null,
            'server' => array_key_exists($name, $_SERVER) ? $_SERVER[$name] : null,
        ];

        putenv($name);
        unset($_ENV[$name], $_SERVER[$name]);

        try {
            $workspace = (string) (require config_path('grout.php'))['workspace'];
        } finally {
            if ($saved['getenv'] !== false) {
                putenv("{$name}={$saved['getenv']}");
            }
            if ($saved['env'] !== null) {
                $_ENV[$name] = $saved['env'];
            }
            if ($saved['server'] !== null) {
                $_SERVER[$name] = $saved['server'];
            }
        }

        $this->assertFileExists("{$workspace}/pnpm-workspace.yaml");
    }
}
