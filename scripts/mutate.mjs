#!/usr/bin/env node
// Run the curated mutation catalogues. A test that cannot fail is not a test.
//
// Each catalogue in tests/mutations/ declares the defects its suite must catch,
// as [label, old, new, expectedTest] tuples. This applies each one, runs the
// suite, and reports whether it was caught, and whether the test that failed
// was the one that CLAIMED to cover it: a mutation caught only by an unrelated
// test is a weaker signal than it looks.
//
// A catalogue exports:
//   TARGET     file to mutate, relative to the repository root
//   RUNNER     'node' (node:test) or 'php' (PHPUnit in the panel image)
//   TESTS      node: test files to run; php: optional --filter pattern
//   MUTATIONS  [label, old, new, expectedTest | null]
//   SURVIVORS  { label: reason } for every expectedTest of null
//
// Verdicts: CAUGHT, WEAK (caught by a different test), ALLOWED (documented
// survivor), SURVIVED (coverage hole) and ANCHOR (the old text matched 0 or 2+
// times, so the mutant would not be what it claims). SURVIVED and ANCHOR fail
// the run.
//
// The working tree is never edited: tracked and untracked-but-not-ignored files
// are exported to a throwaway directory and mutated there. node_modules is
// symlinked, not copied.
//
//   node scripts/mutate.mjs              every catalogue
//   node scripts/mutate.mjs --only fleet catalogues whose name contains "fleet"
//   node scripts/mutate.mjs --staged     test the index (what is being committed)
import { execFileSync, execSync } from 'node:child_process';
import {
    mkdtempSync, mkdirSync, copyFileSync, symlinkSync, rmSync, chmodSync,
    readFileSync, writeFileSync, existsSync, readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const STAGED = args.includes('--staged');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

function exportTree(dest) {
    if (STAGED) {
        execSync(`git checkout-index -a --prefix="${dest}/"`, { cwd: ROOT });
        return;
    }
    const rels = [];
    for (const cmd of [['ls-files', '-z'], ['ls-files', '-o', '--exclude-standard', '-z']]) {
        const out = execFileSync('git', cmd, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
        rels.push(...out.toString().split('\0').filter(Boolean));
    }
    for (const rel of rels) {
        const src = join(ROOT, rel);
        if (!existsSync(src)) continue;
        const dst = join(dest, rel);
        mkdirSync(dirname(dst), { recursive: true });
        copyFileSync(src, dst);
    }
}

async function loadCatalogues() {
    const dir = join(ROOT, 'tests', 'mutations');
    if (!existsSync(dir)) return [];
    const out = [];
    for (const f of readdirSync(dir).sort()) {
        if (!f.endsWith('.mutations.mjs') || f.startsWith('_')) continue;
        const stem = f.replace(/\.mutations\.mjs$/, '');
        if (ONLY && !stem.includes(ONLY)) continue;
        out.push([stem, await import(pathToFileURL(join(dir, f)).href)]);
    }
    return out;
}

const unescape = (s) => s
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Test names from a JUnit report, split into ran and failed. Both runners
// write JUnit, so attribution never depends on scraping console output.
// PHPUnit names data-provider cases "test_x with data set ..."; they count
// as test_x.
function readJunit(file) {
    if (!existsSync(file)) return null;
    const xml = readFileSync(file, 'utf8');
    const failed = new Set();
    let ran = 0;
    for (const m of xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
        const name = m[1].match(/\bname="([^"]*)"/);
        if (!name) continue;
        ran++;
        if (/<(failure|error)\b/.test(m[2] ?? '')) {
            failed.add(unescape(name[1]).replace(/ with data set .*$/s, ''));
        }
    }
    return { failed: [...failed], ran };
}

function runSuite(work, cat, reportDir) {
    const report = join(reportDir, 'junit.xml');
    rmSync(report, { force: true });
    try {
        if (cat.RUNNER === 'php') {
            const filter = cat.TESTS ? ['--filter', cat.TESTS] : [];
            execFileSync(join(work, 'scripts', 'test-php.sh'), ['--log-junit', '/report/junit.xml', ...filter], {
                cwd: work, stdio: 'ignore', env: { ...process.env, DF_REPORT_DIR: reportDir },
            });
        } else {
            execFileSync(process.execPath, [
                '--test', '--test-reporter=junit', `--test-reporter-destination=${report}`, ...cat.TESTS,
            ], { cwd: work, stdio: 'ignore' });
        }
    } catch {
        // A non-zero exit is the expected path for a caught mutation.
    }
    // No report at all means the runner itself broke: never read that as green.
    return readJunit(report) ?? { failed: ['(no report: the test runner did not run)'], ran: 0 };
}

const work = mkdtempSync(join(tmpdir(), 'deepfield-mutate-'));
const reportDir = mkdtempSync(join(tmpdir(), 'deepfield-mutate-report-'));
// The PHP suite runs as the image's own (non-root) user: it must read the
// export, which mkdtemp creates as 0700, and write its report.
chmodSync(work, 0o755);
chmodSync(reportDir, 0o777);
let caught = 0, survived = 0, weak = 0, anchors = 0, done = 0;
try {
    exportTree(work);
    if (!existsSync(join(work, 'src')) || !existsSync(join(work, 'package.json'))) {
        console.error('export produced no src/ or package.json; refusing to run');
        process.exit(2);
    }
    if (existsSync(join(ROOT, 'node_modules'))) {
        symlinkSync(join(ROOT, 'node_modules'), join(work, 'node_modules'), 'dir');
    }

    const catalogues = await loadCatalogues();
    if (catalogues.length === 0) {
        console.error(ONLY ? `no catalogue matching "${ONLY}"` : 'no catalogues in tests/mutations/');
        process.exit(2);
    }
    const total = catalogues.reduce((n, [, c]) => n + c.MUTATIONS.length, 0);

    for (const [name, cat] of catalogues) {
        const target = join(work, cat.TARGET);
        const pristine = readFileSync(target, 'utf8');
        console.log(`\n=== ${name} (${cat.TARGET}, ${cat.RUNNER}) ===`);

        // If the suite is already red, every "caught" verdict below is meaningless.
        const base = runSuite(work, cat, reportDir);
        if (base.failed.length || base.ran === 0) {
            console.error(`  suite is not green before any mutation: ${base.failed.join(', ') || 'no tests ran'}`);
            process.exit(2);
        }
        console.log(`  baseline: ${base.ran} tests green\n`);

        for (const [label, oldSrc, newSrc, expect] of cat.MUTATIONS) {
            const hits = pristine.split(oldSrc).length - 1;
            if (hits !== 1) {
                console.log(`  ANCHOR   ${label}: ${hits} matches for its anchor`);
                anchors++;
            } else {
                writeFileSync(target, pristine.replace(oldSrc, newSrc));
                const { failed } = runSuite(work, cat, reportDir);
                writeFileSync(target, pristine);

                const intentional = expect === null;
                if (failed.length === 0) {
                    if (intentional) console.log(`  ALLOWED  ${label}\n             ${cat.SURVIVORS?.[label] ?? '(no reason recorded)'}`);
                    else { console.log(`  SURVIVED ${label}  (expected "${expect}" to fail)`); survived++; }
                } else if (intentional) {
                    console.log(`  CAUGHT   ${label}  (recorded as allowed, but "${failed[0]}" caught it)`);
                    caught++;
                } else if (failed.includes(expect)) {
                    console.log(`  CAUGHT   ${label}  -> ${expect}`);
                    caught++;
                } else {
                    console.log(`  WEAK     ${label}  -> caught by "${failed[0]}", not "${expect}"`);
                    caught++; weak++;
                }
            }
            done++;
            console.log(`progress ${done}/${total}`);
        }
    }

    const notes = [weak && `${weak} caught by a different test than claimed`,
        anchors && `${anchors} stale anchor(s)`].filter(Boolean);
    console.log(`\ncaught ${caught}, survived ${survived}${notes.length ? ', ' + notes.join(', ') : ''}`);
    process.exitCode = survived || anchors ? 1 : 0;
} finally {
    rmSync(work, { recursive: true, force: true });
    rmSync(reportDir, { recursive: true, force: true });
}
