#!/usr/bin/env node
// Runs a gate command and repeats its results in the last lines, so nobody has to search
// the log: `node scripts/gate-summary.mjs <command> [args…]`. Passes the exit code on.
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { createInterface } from 'node:readline';
import { stripVTControlCharacters } from 'node:util';

const RESULTS = [
  ['failed spec', /^FAIL +(.*)/],
  ['specs', /^Tests +(.*)/],
  ['coverage', /^All files *\|(.*)/],
  ['e2e', /^(\d+ (?:passed|failed|flaky|skipped|interrupted|did not run)\b.*)/],
  // The tests Playwright lists under "1 failed" and "1 flaky".
  ['e2e test', /^\[\w+\] › (.*)/],
  ['failed', /^ERROR: (.*)/],
];

const [command, ...args] = process.argv.slice(2);
const found = [];
const child = spawn(command, args, { stdio: ['inherit', 'pipe', 'pipe'] });

function relay(stream, out) {
  createInterface({ input: stream }).on('line', (line) => {
    out.write(`${line}\n`);
    // `[verify:fast] [test ] ` in front of a line comes from run-s and run-p.
    const text = stripVTControlCharacters(line).replace(/^(\[[\w:-]+ *\] )*\s*/, '');
    for (const [label, pattern] of RESULTS) {
      const match = pattern.exec(text);
      if (match) found.push(`${label}: ${match[1].trim()}`);
    }
  });
}
relay(child.stdout, process.stdout);
relay(child.stderr, process.stderr);

child.on('error', (error) => {
  console.error(`gate-summary: cannot run "${command}": ${error.message}`);
  process.exitCode = 1;
});
child.on('close', (code, signal) => {
  const exitCode = code ?? 128 + constants.signals[signal];
  console.log(
    ['', `gate ${exitCode === 0 ? 'GREEN' : 'RED'} (exit ${exitCode})`, ...found].join('\n  '),
  );
  process.exitCode = exitCode;
});
