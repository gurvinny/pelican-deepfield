// Defects the PHP suite must catch in the theme class. See scripts/mutate.mjs.
export const TARGET = 'src/DeepfieldPlugin.php';
export const RUNNER = 'php';
export const TESTS = null;

export const MUTATIONS = [
    ['bool coerce misses "yes"', "'1', 'true', 'on', 'yes' => true,", "'1', 'true', 'on' => true,", 'test_coerce'],
    ['bool garbage reads as false', "                default => $spec['default'],\n            };", "                default => false,\n            };", 'test_coerce'],
    ['enum match is loose', "in_array($value, $spec['values'], true)", "in_array($value, $spec['values'])", 'test_coerce'],
    ['unknown key gets a value', "        if ($spec === null) {\n            return null;", "        if ($spec === null) {\n            return false;", 'test_unknown_key_is_rejected'],
    ['colours stay on when switched off', "if (! $this->settings()['panel_colors']) {", 'if (false) {', 'test_colours_follow_the_setting'],
    ['font fetched from a CDN', "    public function getThemeFont(): ?string\n    {\n        // Fonts are self-hosted in the stylesheet. Returning a name here would\n        // make the panel fetch it from Bunny Fonts, a third-party round trip.\n        return null;", "    public function getThemeFont(): ?string\n    {\n        return 'Inter';", 'test_fonts_are_self_hosted'],
    ['telemetry on every page', "        if (! in_array(self::CONSOLE_PAGE, $scopes, true)) {\n            return '';", "        if (false) {\n            return '';", 'test_telemetry_frame_renders_only_on_the_console'],
    ['fleet on every page', "        if (! in_array(self::SERVER_LIST_PAGE, $scopes, true)) {\n            return '';", "        if (false) {\n            return '';", 'test_fleet_frame_renders_only_on_the_server_list'],
    ['future state counts as offline', "return self::STATE_BUCKETS[$state] ?? 'busy';", "return self::STATE_BUCKETS[$state] ?? 'offline';", 'test_every_pelican_state_has_a_fleet_bucket'],
    ['suspended counts as offline', "'suspended' => 'unavailable',", "'suspended' => 'offline',", 'test_every_pelican_state_has_a_fleet_bucket'],
    ['unavailable cell always hidden', "($key === 'unavailable' && ! $anyUnavailable ? ' hidden' : '')", "($key === 'unavailable' ? ' hidden' : '')", 'test_fleet_frame_shows_the_unavailable_cell_when_a_server_needs_it'],
    ['fleet json keeps raw <', 'json_encode($value, JSON_HEX_TAG | ', 'json_encode($value, ', 'test_fleet_json_cannot_break_out_of_its_script_element'],
    ['head settings unescaped', "$settings = htmlspecialchars((string) json_encode($this->settings()), ENT_QUOTES, 'UTF-8');", '$settings = (string) json_encode($this->settings());', 'test_head_escapes_and_allowlists'],
    ['console dark setting ignored', "$settings['console_always_dark'] ? 'dark' : 'auto'", "'auto'", 'test_body_reflects_console_and_colour_settings'],
    ['colour attribute inverted', "$settings['panel_colors'] ? '1' : '0'", "$settings['panel_colors'] ? '0' : '1'", 'test_body_reflects_console_and_colour_settings'],
    ['save drops hidden fields', "$raw = array_key_exists($key, $data) ? $data[$key] : $current[$key];", "$raw = $data[$key] ?? null;", 'test_save_writes_every_key_and_keeps_hidden_fields'],
    ['save writes bools as 1/0', "? ($value ? 'true' : 'false')", "? ($value ? '1' : '0')", 'test_save_writes_every_key_and_keeps_hidden_fields'],
    ['many servers still poll live', '$live = $all->count() <= self::LIVE_STATUS_LIMIT;', '$live = true;', null],
    ['cached status ignored past the limit', "return is_object($cached) && isset($cached->value) ? (string) $cached->value : 'unknown';", "return 'unknown';", null],
];

export const SURVIVORS = {
    'many servers still poll live': 'Needs a database with more than 100 servers; checked on the rig, not in the unit suite.',
    'cached status ignored past the limit': 'Needs Eloquent servers and the cache; checked on the rig, not in the unit suite.',
};
