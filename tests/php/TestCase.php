<?php

declare(strict_types=1);

namespace Gurvinny\Deepfield\Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Application;
use PHPUnit\Framework\TestCase as Base;

abstract class TestCase extends Base
{
    protected Application $app;

    protected string $envDir;

    /** Boot a fresh panel application whose .env is a temp file this test owns. */
    protected function boot(?string $env = "APP_KEY=base64:".'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='."\nAPP_INSTALLED=true\n"): Application
    {
        $this->envDir = sys_get_temp_dir().'/df-'.bin2hex(random_bytes(6));
        mkdir($this->envDir);

        if ($env !== null) {
            file_put_contents($this->envDir.'/.env', $env);
        }

        /** @var Application $app */
        $app = require DF_PANEL.'/bootstrap/app.php';
        $app->useEnvironmentPath($this->envDir);
        $app->make(Kernel::class)->bootstrap();

        return $this->app = $app;
    }

    protected function envFile(): string
    {
        return $this->envDir.'/.env';
    }

    protected function tearDown(): void
    {
        // Laravel's bootstrap installs global error and exception handlers.
        if (isset($this->app)) {
            \Illuminate\Foundation\Bootstrap\HandleExceptions::flushState($this);
            $this->app->flush();
            unset($this->app);
        }

        if (isset($this->envDir) && is_dir($this->envDir)) {
            array_map('unlink', glob($this->envDir.'/{,.}[!.,!..]*', GLOB_BRACE) ?: []);
            @rmdir($this->envDir);
        }

        parent::tearDown();
    }
}
