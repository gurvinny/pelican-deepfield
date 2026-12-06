// Parse the shipped stylesheet strictly. The panel compiles it with Vite on
// install, so a syntax error surfaces on someone's server as a failed build;
// this moves that failure to the pull request.
import { readFileSync } from 'node:fs';
import { transform } from 'lightningcss';

const file = process.argv[2] ?? 'resources/css/deepfield.css';
const warnings = [];
try {
    const result = transform({
        filename: file,
        code: readFileSync(file),
        errorRecovery: false,
    });
    warnings.push(...result.warnings);
} catch (error) {
    const at = error.loc ? `:${error.loc.line}:${error.loc.column}` : '';
    console.error(`${file}${at}: ${error.message}`);
    process.exit(1);
}
for (const w of warnings) {
    console.error(`${file}:${w.loc.line}:${w.loc.column}: ${w.message}`);
}
if (warnings.length) process.exit(1);
console.log(`${file}: parses clean`);
