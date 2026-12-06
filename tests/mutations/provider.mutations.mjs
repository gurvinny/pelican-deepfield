// Defects the PHP suite must catch in the service provider. See scripts/mutate.mjs.
export const TARGET = 'src/Providers/DeepfieldPluginProvider.php';
export const RUNNER = 'php';
export const TESTS = null;

export const MUTATIONS = [
    ['settings ignore the env file', "DeepfieldPlugin::coerce($key, $stored[$spec['env']] ?? null)", 'DeepfieldPlugin::coerce($key, null)', 'test_settings_are_read_from_the_env_file'],
    ['upgrade ignores an unreadable env', '! $this->envRead || ', '', 'test_never_writes_an_env_it_could_not_parse'],
    ['upgrade runs on a fresh install', " || ! config('app.installed', true)", '', 'test_skips_a_panel_that_is_not_installed'],
    ['upgrade runs twice', 'array_key_exists(self::MIGRATED_KEY, $this->env) || ', '', 'test_respects_the_marker_even_without_a_default'],
    ['upgrade overrides the admin', " || array_key_exists('FILAMENT_DEFAULT_THEME', $this->env)", '', 'test_respects_an_explicit_admin_choice'],
    ['env keeps foreign keys', "(str_starts_with($key, 'DEEPFIELD_') || $key === 'FILAMENT_DEFAULT_THEME') && is_string($value)", 'is_string($value)', 'test_env_file_read_keeps_only_deepfield_keys'],
];

export const SURVIVORS = {};
