<?php

/*
 * Runs inside the official panel image, so the classes under test meet the
 * panel's real HasTheme contract, Filament and Laravel rather than stubs.
 * scripts/test-php.sh mounts the repo at /var/www/html/plugins/deepfield.
 */

declare(strict_types=1);

const DF_PANEL = '/var/www/html';
const DF_ROOT = __DIR__.'/../..';

require DF_PANEL.'/vendor/autoload.php';

spl_autoload_register(static function (string $class): void {
    $prefix = 'Gurvinny\\Deepfield\\';
    if (str_starts_with($class, $prefix)) {
        $file = DF_ROOT.'/src/'.str_replace('\\', '/', substr($class, strlen($prefix))).'.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

require __DIR__.'/TestCase.php';
