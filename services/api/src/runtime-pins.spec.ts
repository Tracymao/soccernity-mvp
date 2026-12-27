import * as fs from 'fs';
import * as path from 'path';

// Facts about how the API process is started on Render that other code relies on, read as text like env-completeness.spec.ts:
//  - both API services (staging and production) build from the one Dockerfile;
//  - that Dockerfile sets NODE_ENV=production, which is what cors-options.ts and the start-up checks
//    (validate-runtime-env.ts) key on, so staging runs the production rules (no localhost origins);
//  - render.yaml never sets NODE_ENV by hand (it would also apply at build time and drop devDependencies);
//  - the API runs on UTC, set in the Dockerfile and in both render.yaml API services.
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const yamlText = fs.readFileSync(path.join(REPO_ROOT, 'render.yaml'), 'utf8').replace(/\r\n/g, '\n');
const dockerfile = fs.readFileSync(path.join(REPO_ROOT, 'services', 'api', 'Dockerfile'), 'utf8').replace(/\r\n/g, '\n');

// The text of one service block: from its `name:` line to the next top-level `  - type:` entry.
function serviceBlock(name: string): string {
  const start = yamlText.indexOf(`    name: ${name}\n`);
  expect(start).toBeGreaterThan(-1);
  const next = yamlText.indexOf('\n  - type:', start);
  return yamlText.slice(start, next === -1 ? undefined : next);
}

const API_SERVICES = ['soccernity-api-staging', 'soccernity-api'] as const;

describe('how the API process is started', () => {
  it.each(API_SERVICES)('%s builds from the API Dockerfile', (name) => {
    expect(serviceBlock(name)).toContain('dockerfilePath: ./services/api/Dockerfile');
  });

  it('the Dockerfile runtime stage sets NODE_ENV=production, so staging and production both run the production rules', () => {
    const runtime = dockerfile.slice(dockerfile.indexOf('AS runtime'));
    expect(runtime).toMatch(/^ENV NODE_ENV=production$/m);
  });

  it('render.yaml never sets NODE_ENV as an environment variable', () => {
    expect(yamlText).not.toMatch(/^\s*-\s*key:\s*NODE_ENV\s*$/m);
  });

  it('the Dockerfile runtime stage pins the time zone to UTC', () => {
    const runtime = dockerfile.slice(dockerfile.indexOf('AS runtime'));
    expect(runtime).toMatch(/^ENV TZ=UTC$/m);
  });

  it.each(API_SERVICES)('%s pins TZ=UTC', (name) => {
    expect(serviceBlock(name)).toMatch(/- key: TZ\n\s+value: UTC\n/);
  });
});
