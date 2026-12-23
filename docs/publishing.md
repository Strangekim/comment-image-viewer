# Publishing Comment Image Viewer

Pull requests and pushes run [Test and package](../.github/workflows/ci.yml). Download the VSIX artifact from a successful run, extract it and select **Extensions → … → Install from VSIX…** in a disposable VS Code profile. CI does not receive a publishing token.

## Release a reviewed version

1. Complete the [editing checks](marketplace-baseline.md) and review the VSIX contents. Confirm that the version in both package files is higher than the last public version. Replace the unreleased heading in the changelog with the release date when ready.
2. Review changes to both workflows. Merge the intended revision to `main` and check the new commit's CI result. Merging by itself does not publish.
3. When authorized to release, open **Actions → Publish to VS Code Marketplace → Run workflow**. Select **main** and enter the exact manifest version without a leading `v`. Running this workflow can publish the extension publicly.
4. Confirm the new version on the [Marketplace version history](https://marketplace.visualstudio.com/items?itemName=Strangekim.comment-image-viewer&ssr=false#version-history) and verify installation in a clean profile. If a release needs correction, prepare a higher version with the fix.

## How the gates work

The Marketplace trusted publishing policy must match `Strangekim/comment-image-viewer` and workflow filename `publish.yml`. No GitHub environment is configured. Manual dispatch becomes available on the default branch. The workflow checks the repository, branch and version, then runs CI on that revision. The release job requires a successful build and downloads the verified artifact from that same run. It checks the publisher, extension name and version again before posting the package using OIDC. Only the publishing job requests an identity token. No PAT is needed.

Restrict write access to the repository. For stronger controls, configure a protected GitHub environment and require that exact environment in both the release job and the Marketplace policy. Treat modifications to the trusted workflow as release-sensitive.

[Microsoft publishing guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-with-github-actions-and-trusted-publishing)
