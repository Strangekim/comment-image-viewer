# Changelog

## 0.2.0 (2026-12-23)

- Save pasted screenshots in a configurable `.images` subfolder with short numbered names. Enable `commentImageViewer.promptForName` to name each file.
- Drag the corner handle in **Resize or Annotate Image** to adjust the preview percentage.
- Update image references when an image or its folder moves within a workspace folder in VS Code. Disable this with `commentImageViewer.updateOnRename`.
- Mark up screenshots with rectangles, arrows and text. Applying annotations saves a separate PNG and points the current comment to it.
- Keep annotated image paths relative when Windows uses a short name for the workspace directory.
- Render a subset of Mermaid diagrams inline and on hover from single-line or multiline `@mermaid` comments, entirely offline.

## 0.1.1 (2026-12-23)

- Refresh the extension icon for light and dark themes. The smaller PNG reduces the download size.

## 0.1.0 (2026-12-23)

- Reserve space for local image previews in collapsible VS Code comment threads. Keep selections, multiple cursors and normal line breaks intact while editing. Addresses [issue #1](https://github.com/Strangekim/comment-image-viewer/issues/1).
- Support indented image comments, optional sizing, Markdown image links, additional languages, previews on hover and opening the original beside the code.
- Add image paste and drop on blank lines in trusted folders. Keep ordinary text paste unchanged.
- Restrict previews to local images and report unreadable references on hover. Exclude development files and test assets from the VSIX.

## 0.0.10

Marketplace baseline from April 23, 2025. Supported JavaScript image comments with percentage scaling.
