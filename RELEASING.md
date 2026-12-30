# Release the interceptor

This file and `release.sh` are for LangGuard developers. They are not in the release zip.

## Make a release

1. Set the new `version` in `package.json` and merge the change to `main`.
2. Write the release notes in a file.
3. On `main`, run `./release.sh --notes-file <file>`. It runs `node --test`, makes `agentcore-gateway-interceptor.zip` with `git archive`, and creates the GitHub release `v<version>` with the zip.

Do not mark a release as a pre-release: the download link `releases/latest/download/agentcore-gateway-interceptor.zip` skips pre-releases.

The webapp has a copy of this package for its contract tests. After a merge to `main`, update that copy with `node scripts/sync-agentcore-interceptor.mjs --repo <this checkout>` in the webapp.

## Change the Terraform version of deploy.sh

`terraform-release/` has the HashiCorp sums file of the version, its GPG signature and the HashiCorp public key (fingerprint `C874 011F 0AB4 0511 0D02 1055 3436 5D94 72D7 468F`). `deploy.sh` downloads only the Terraform zip.

1. Replace the two `terraform_<version>_SHA256SUMS` files with the files of the new version from `https://releases.hashicorp.com/terraform/<version>/`.
2. Set `TF_VERSION` in `deploy.sh`.
3. Run `node --test test/deploy-terraform.test.mjs`. It checks the signature and the key.
