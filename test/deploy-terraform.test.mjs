import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RELEASE = join(PACKAGE, 'terraform-release');
const HASHICORP_KEY = 'C874011F0AB405110D02105534365D9472D7468F';
const script = readFileSync(join(PACKAGE, 'deploy.sh'), 'utf8');
const version = /^TF_VERSION=(\S+)/m.exec(script)[1];
const sumsName = `terraform_${version}_SHA256SUMS`;

/** Runs the shipped `ensure_terraform` with no Terraform in the shell and a `curl` that saves `tampered`. */
function getTerraform(change = () => {}) {
  const here = mkdtempSync(join(tmpdir(), 'lg-deploy-'));
  try {
    cpSync(RELEASE, join(here, 'terraform-release'), { recursive: true });
    change(join(here, 'terraform-release'));
    const bin = join(here, 'path');
    mkdirSync(bin);
    writeFileSync(join(bin, 'terraform'), '#!/bin/sh\nexit 1\n');
    writeFileSync(join(bin, 'curl'), `#!/bin/sh\necho "$4" >> '${here}/urls'\necho tampered > "$3"\n`);
    for (const name of ['terraform', 'curl']) chmodSync(join(bin, name), 0o755);
    const ensure = /^ensure_terraform\(\) \{\n[\s\S]*?^\}/m.exec(script)[0];
    const out = spawnSync('bash', ['-c', `set -euo pipefail\nsay() { :; }\nfail() { echo "ERROR: $*" >&2; exit 1; }\n${ensure}\nensure_terraform`], {
      encoding: 'utf8',
      env: { ...process.env, HERE: here, TF_VERSION: version, PATH: `${bin}:${process.env.PATH}` },
    });
    const urls = existsSync(join(here, 'urls')) ? readFileSync(join(here, 'urls'), 'utf8').trim().split('\n') : [];
    return { ...out, urls, installed: existsSync(join(here, '.bin', 'terraform')) };
  } finally {
    rmSync(here, { recursive: true, force: true });
  }
}

test('HashiCorp signed the sums in the package', () => {
  const sums = join(RELEASE, sumsName);
  const home = mkdtempSync(join(tmpdir(), 'lg-gpg-'));
  const args = ['--batch', '--no-options', '--no-default-keyring', '--keyring', join(RELEASE, 'hashicorp.gpg'), '--status-fd', '1'];
  const out = spawnSync('gpg', [...args, '--verify', `${sums}.sig`, sums], { encoding: 'utf8', env: { ...process.env, GNUPGHOME: home } });
  rmSync(home, { recursive: true, force: true });
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, new RegExp(`VALIDSIG .* ${HASHICORP_KEY}$`, 'm'));
});

test('refuses a zip that does not match, and downloads nothing but the zip', () => {
  const out = getTerraform();
  assert.equal(out.status, 1);
  assert.match(out.stderr, /The Terraform download does not match its SHA-256 sum/);
  assert.equal(out.installed, false);
  assert.equal(out.urls.length, 1);
  assert.match(out.urls[0], new RegExp(`^https://releases\\.hashicorp\\.com/terraform/${version}/terraform_${version}_\\w+\\.zip$`));
});

test('refuses changed sums before the download', () => {
  const out = getTerraform((release) => writeFileSync(join(release, sumsName), 'changed\n'));
  assert.equal(out.status, 1);
  assert.match(out.stderr, /The HashiCorp signature of .* is not valid/);
  assert.deepEqual(out.urls, []);
});
