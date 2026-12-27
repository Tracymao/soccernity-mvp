import * as fs from 'fs';
import * as path from 'path';

// Founder decision 2026-11-14 (build-register B-134): the Playwright suite runs in CI ON DEMAND ONLY. It takes hours
// of test time (three parallel parts since pre-launch FX10), so it must never run on pull requests, pushes or a schedule, must never become a required check, and
// needs no secrets (the suite uses local fakes). This spec reads the workflow as text, same style as
// render-static-sites.spec.ts, and fails if any of that drifts. It cannot prove the workflow runs on GitHub; the
// first run has to be started by hand from the Actions tab after the file is on the default branch.
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const workflowPath = path.join(REPO_ROOT, '.github', 'workflows', 'e2e-playwright.yml');
const workflow = fs.readFileSync(workflowPath, 'utf8').replace(/\r\n/g, '\n');
const ci = fs.readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

// Lines of the top-level `on:` block, so a trigger name inside a comment or a step cannot confuse the checks.
function onBlock(): string[] {
  const lines = workflow.split('\n');
  const start = lines.findIndex((l) => /^on:\s*$/.test(l));
  if (start < 0) throw new Error('e2e-playwright.yml has no top-level "on:" block');
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break; // next top-level key
    out.push(lines[i]);
  }
  return out;
}

// The text of one job: from its "  <name>:" line under jobs: to the next job or the end of the file.
function jobBlock(name: string): string {
  const lines = workflow.split('\n');
  const jobs = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  const start = lines.findIndex((l, i) => i > jobs && l === `  ${name}:`);
  if (jobs < 0 || start < 0) throw new Error(`e2e-playwright.yml has no job "${name}"`);
  let end = start + 1;
  while (end < lines.length && !/^ {0,2}[A-Za-z]/.test(lines[end])) end++;
  return lines.slice(start, end).join('\n');
}

// The only lines outside an env: block that may look at an input. Each only asks whether spec_filter is empty and
// yields a fixed value, so no typed text is ever pasted anywhere.
const FIXED_CHOICES_ON_SPEC_FILTER = [
  "part: ${{ fromJSON(inputs.spec_filter == '' && '[1, 2, 3]' || '[1]') }}",
  "timeout-minutes: ${{ inputs.spec_filter == '' && 180 || 330 }}",
  "timeout-minutes: ${{ inputs.spec_filter == '' && 150 || 300 }}",
];

describe('.github/workflows/e2e-playwright.yml', () => {
  it('is triggered by workflow_dispatch and by nothing else', () => {
    const triggers = onBlock()
      .map((l) => /^ {2}([a-z_]+):/.exec(l)?.[1])
      .filter((t): t is string => Boolean(t));
    expect(triggers).toEqual(['workflow_dispatch']);
  });

  it('never names a pull request, push, schedule or other automatic trigger anywhere as a YAML key', () => {
    const automatic = /^\s*(pull_request|pull_request_target|push|schedule|workflow_run|repository_dispatch|release|issue_comment|check_suite|status):/m;
    expect(automatic.test(workflow)).toBe(false);
  });

  it('uses no secrets and asks for no write permission', () => {
    expect(workflow).not.toMatch(/\$\{\{\s*secrets\./);
    expect(workflow).not.toMatch(/GITHUB_TOKEN/);
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(workflow).not.toMatch(/^\s*[a-z-]+: write\s*$/m);
  });

  it('queues a second dispatch instead of overlapping it or cancelling the first', () => {
    expect(workflow).toMatch(/^concurrency:\n {2}group: e2e-playwright\n {2}cancel-in-progress: false\n/m);
  });

  it('splits a whole run into a matrix of 3 and runs a filtered run as one job', () => {
    const job = jobBlock('playwright');
    expect(job).toContain("\n        part: ${{ fromJSON(inputs.spec_filter == '' && '[1, 2, 3]' || '[1]') }}\n");
    expect(job).toMatch(/^ {6}fail-fast: false$/m); // one failing part must not cancel the others
    expect(job).not.toMatch(/max-parallel/); // the parts run side by side
  });

  it('shards only a whole run, with Playwright itself: --shard=1/3 to 3/3 with one weight per part', () => {
    expect(workflow).toMatch(
      /^ {10}SHARD: \$\{\{ inputs\.spec_filter == '' && format\('\{0\}\/\{1\}', matrix\.part, strategy\.job-total\) \|\| '' \}\}$/m,
    );
    expect(workflow).toContain('if [ -n "$SHARD" ]; then shard_args=(--shard="$SHARD"); fi');
    expect(workflow).toContain('npm test -- "${shard_args[@]}" "${spec_args[@]}"');
    const weights = /^ {10}PWTEST_SHARD_WEIGHTS: \$\{\{ inputs\.spec_filter == '' && '([\d:]+)' \|\| '' \}\}$/m.exec(workflow);
    expect(weights).not.toBeNull();
    // Playwright refuses to start when the number of weights differs from the number of shards.
    expect(weights![1].split(':')).toHaveLength(3);
  });

  it('gives each part its own Postgres and Redis, so nothing is shared between parts', () => {
    const job = jobBlock('playwright');
    expect(job).toMatch(/^ {4}services:\n {6}postgres:\n {8}image: postgres:16$/m);
    expect(job).toMatch(/^ {6}redis:\n {8}image: redis:7$/m);
  });

  it('allows a part 150 minutes of tests in a 180 minute job, and a filtered run 300 in 330', () => {
    const job = jobBlock('playwright');
    // the test step's limit is the tighter one, so the artifact upload still runs after a hang
    expect(job).toContain("\n    timeout-minutes: ${{ inputs.spec_filter == '' && 180 || 330 }}\n");
    expect(job).toContain("\n        timeout-minutes: ${{ inputs.spec_filter == '' && 150 || 300 }}\n");
  });

  it('has a summary job that runs after every part, even a failed one, and adds up what each part uploaded', () => {
    const summary = jobBlock('summary');
    expect(summary).toMatch(/^ {4}needs: playwright$/m);
    expect(summary).toMatch(/^ {4}if: always\(\)$/m);
    expect(summary).toMatch(/uses: actions\/download-artifact@/);
    expect(summary).toMatch(/^ {10}pattern: e2e-playwright-\$\{\{ github\.run_id \}\}-part-\*$/m);
    expect(summary).toMatch(/^ {10}PARTS_EXPECTED: \$\{\{ inputs\.spec_filter == '' && '3' \|\| '1' \}\}$/m);
    expect(summary).toContain('results.json');
    expect(summary).toContain('GITHUB_STEP_SUMMARY');
  });

  it('names each part\'s artifact after the part and keeps it 14 days', () => {
    const job = jobBlock('playwright');
    expect(job).toMatch(
      /^ {10}name: e2e-playwright-\$\{\{ github\.run_id \}\}-part-\$\{\{ matrix\.part \}\}-of-\$\{\{ strategy\.job-total \}\}$/m,
    );
    expect(job).toMatch(/^ {10}retention-days: 14$/m);
    expect(job).toContain('e2e/.run/shard-part.json');
  });

  it('uploads results, logs and failure artifacts even when the run fails, including the hidden .run directory', () => {
    expect(workflow).toMatch(/if: always\(\)\n\s+uses: actions\/upload-artifact@/);
    expect(workflow).toMatch(/include-hidden-files: true/);
    expect(workflow).toContain('e2e/.run/results.json');
    expect(workflow).toContain('e2e/.run/*.log');
    expect(workflow).toContain('e2e/.run/artifacts/');
  });

  it('takes the three inputs the founder asked for, and passes them through environment variables', () => {
    expect(workflow).toMatch(/^ {6}spec_filter:/m);
    expect(workflow).toMatch(/^ {6}test_clock_iso:/m);
    expect(workflow).toMatch(/^ {6}admin_2fa_enforced:/m);
    expect(workflow).toMatch(/SPEC_FILTER: \$\{\{ inputs\.spec_filter \}\}/);
    expect(workflow).toMatch(/QA_TEST_CLOCK_ISO: \$\{\{ inputs\.test_clock_iso \}\}/);
    // the boolean becomes the exact string 'true' or an empty string, and only through the step's env block
    expect(workflow).toMatch(/^ {10}ADMIN_2FA_ENFORCED: \$\{\{ inputs\.admin_2fa_enforced && 'true' \|\| '' \}\}$/m);
  });

  it('declares admin_2fa_enforced as a boolean that defaults to false, with a description', () => {
    const lines = workflow.split('\n');
    const start = lines.findIndex((l) => /^ {6}admin_2fa_enforced:\s*$/.test(l));
    expect(start).toBeGreaterThan(-1);
    const block: string[] = [];
    for (let i = start + 1; i < lines.length; i++) {
      if (/^ {0,6}\S/.test(lines[i])) break; // next input or next top-level key
      block.push(lines[i]);
    }
    const text = block.join('\n');
    expect(text).toMatch(/^ {8}description:/m);
    expect(text).toMatch(/^ {8}default: false$/m);
    expect(text).toMatch(/^ {8}type: boolean$/m);
  });

  it('never pastes any input into a run: line or a shell script, so none can be injected as a command', () => {
    expect(workflow).not.toMatch(/run:.*\$\{\{\s*inputs\./);
    // also inside multi-line run: blocks: every ${{ inputs.* }} sits on an env: line (KEY: ${{ ... }}) or is one of the
    // fixed choices above. "inputs." is looked for anywhere inside the braces, including after a format() string.
    const offenders = workflow
      .split('\n')
      .filter((l) => /\$\{\{.*inputs\./.test(l))
      .filter((l) => !/^\s+[A-Z][A-Z0-9_]*: \$\{\{/.test(l))
      .filter((l) => !FIXED_CHOICES_ON_SPEC_FILTER.includes(l.trim()));
    expect(offenders).toEqual([]);
  });

  it('is not part of ci.yml, so it cannot become one of its required checks', () => {
    expect(ci).not.toMatch(/playwright/i);
    expect(ci).not.toContain('e2e-playwright');
  });
});
