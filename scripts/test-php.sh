#!/usr/bin/env bash
# Run the PHP suite inside the official panel image, against its real Laravel,
# Filament and HasTheme contract. Extra arguments go to PHPUnit.
#
#   scripts/test-php.sh                       # whole suite
#   scripts/test-php.sh --filter Upgrade      # one area
#   PANEL_IMAGE=ghcr.io/pelican/panel:v1.0.0-rc.3 scripts/test-php.sh
#   DF_REPORT_DIR=/tmp/out scripts/test-php.sh --log-junit /report/junit.xml
#
# The repository is mounted read-only; DF_REPORT_DIR, when set, is mounted
# writable at /report for PHPUnit's logs (the mutation runner reads them).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="${PANEL_IMAGE:-ghcr.io/pelican/panel:v1.0.0-rc.4}"
PHPUNIT_VERSION="12.5.47"
PHPUNIT_SHA256="d5bc7a6b007753dc0b96617cd5fd1446502d18a1727f84c7fbb62ac7a1a808ce"
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/deepfield"
PHAR="$CACHE/phpunit-$PHPUNIT_VERSION.phar"

mkdir -p "$CACHE"
if [ ! -s "$PHAR" ]; then
    curl -fsSL -o "$PHAR.tmp" "https://phar.phpunit.de/phpunit-$PHPUNIT_VERSION.phar"
    mv "$PHAR.tmp" "$PHAR"
fi
# Pinned: a substituted phar would run with the repo mounted.
echo "$PHPUNIT_SHA256  $PHAR" | sha256sum -c --quiet - || { rm -f "$PHAR"; echo "phpunit.phar checksum mismatch" >&2; exit 1; }

REPORT=()
if [ -n "${DF_REPORT_DIR:-}" ]; then
    REPORT=(-v "$DF_REPORT_DIR":/report)
fi

exec docker run --rm \
    --entrypoint php \
    "${REPORT[@]}" \
    -v "$ROOT":/var/www/html/plugins/deepfield:ro \
    -v "$PHAR":/opt/phpunit.phar:ro \
    -w /var/www/html/plugins/deepfield/tests/php \
    "$IMAGE" /opt/phpunit.phar -c phpunit.xml "$@"
