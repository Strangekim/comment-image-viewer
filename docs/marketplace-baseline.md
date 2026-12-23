# Comparing the Marketplace build with main

Compared on 2026-12-23 before preparing the 0.1.0 candidate.

| Input | Identity |
| --- | --- |
| Repository | [Strangekim/comment-image-viewer at 9a82709](https://github.com/Strangekim/comment-image-viewer/tree/9a82709cbee0c1f7020777ff5a408589064c8b92), package 0.0.1 |
| Distribution | [Marketplace 0.0.10 VSIX](https://marketplace.visualstudio.com/_apis/public/gallery/publishers/Strangekim/vsextensions/comment-image-viewer/0.0.10/vspackage), published 2025-04-23 |
| Decoded VSIX | 3,292,051 bytes, SHA-256 `db087cf24131df5b86a810896caed4f9d2319cc8c288cacc39d87e15aa9d2bee` |

The archive contains a minified `extension/dist/extension.js` without a source map. The comparison covers the shipped behavior and manifest. The original TypeScript for 0.0.10 cannot be reconstructed exactly from this archive.

## Evidence for [issue #1](https://github.com/Strangekim/comment-image-viewer/issues/1)

| Behavior | GitHub 0.0.1 | Marketplace 0.0.10 |
| --- | --- | --- |
| Position | Empty range at the next line's first column | Same |
| Layout | Block styling and CSS scaling without reserved lines | Same, plus a 6 px top margin |
| Selection after refresh | No assignment | Replaces all selections with a single collapsed selection at the saved active position |
| Activation | Console message | Additional UI notification |
| Error handling | No local catch | Logs resolved file paths and catches errors creating the options object |
| Parsing | Unindented `// @img path N%`, split on LF, JavaScript activation | Same |
| Manifest | Version 0.0.1 | Version 0.0.10 and a `files` list |
| Sample | `sample2.jpg` at 60%, missing | `sample2.png` at 20%, present |

An isolated replay of the text-change handler with two cursors in a VS Code API stub produced **2 → 2** cursors on main and **2 → 1** in the shipped bundle. Both generated the same empty range on line 2. This confirms loss of selections in 0.0.10. The replay alone does not establish every reported typing symptom or reproduce a particular keyboard layout.

The README, changelog, license text and icon match. The public package also includes a 2,793,231-byte sample image, the sample script and three Windows download metadata files. The candidate packages only the extension bundle, icon, legal notices, documentation and manifests.

## Regression checks

1. Open the test fixture with the extension running. Confirm that the preview occupies its own space above the next source line.
2. Type twice with two cursors on the following lines. Check both insertions and undo. Test Enter and insertion between two characters.
3. Toggle previews, check that the next line moves up and confirm the source is unchanged. Delete the directive and undo.
4. Check a local image with spaces and parentheses in its filename. Verify that a missing or oversized image only produces a hover explanation.
5. On Windows and macOS, check a real clipboard screenshot, file drop, IME composition and undo with the packaged VSIX before a public release.

The CI workflow runs tests on Linux. Its visual test uses two known colors in an isolated virtual display. It compares the image's bottom row with the top of the first code line and checks that hiding the image frees vertical space. It does not upload screenshots or the framebuffer.
