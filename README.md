# Comment Image Viewer

**[Install for VS Code](https://marketplace.visualstudio.com/items?itemName=Strangekim.comment-image-viewer)** · [한국어 사용법](https://github.com/Strangekim/comment-image-viewer/blob/4b28e5253158a337573d5d1fafb5e72055c11e03/docs/ko.md) · [Changelog](https://github.com/Strangekim/comment-image-viewer/blob/4b28e5253158a337573d5d1fafb5e72055c11e03/CHANGELOG.md)

Keep a screenshot or diagram in view while you edit the code it explains. Write `// @img ./cart.png` on its own line and VS Code makes room for the image. The next line stays editable, even with multiple cursors.

![Fixing a cart total in VS Code with a screenshot above the calculation](https://raw.githubusercontent.com/Strangekim/comment-image-viewer/4b28e5253158a337573d5d1fafb5e72055c11e03/docs/images/preview.gif)

The demo shows the unreleased 0.2.0 build. The Marketplace link installs the latest published version.

## Try it in a minute

1. Open a trusted local folder in VS Code 1.99 or later.
2. Download [cart.png](https://raw.githubusercontent.com/Strangekim/comment-image-viewer/4b28e5253158a337573d5d1fafb5e72055c11e03/docs/images/cart.png) and create `cart.js` in the same folder.
3. Paste this into `cart.js`. The screenshot shows a bug. Two bags at `$24` each should cost `$48`, but the cart displays `$24`.

```js
// @img ./cart.png 100%
const price = 24;
const qty = 2;
const total = price * qty;
```

The fixed calculation returns 48. The screenshot stays as a reference. Collapse it with the arrow in the preview header.

## Add your own image

| Start with | What to do |
| --- | --- |
| A screenshot on the clipboard | Paste on a blank line in a saved file. If the clipboard also contains text, choose **Paste As… → Insert Image Comment**. |
| An image in the project | Drop a single image onto a blank line and choose **Insert Image Comment** to link the existing file. |
| A path you know | Write `@img` on its own comment line. Paths are relative to the source file and may contain spaces. |

Paste and drop require a trusted local workspace folder. Commit referenced images alongside your code.

- **Screenshot names.** Pasted PNGs use `.images/image.png`, `.images/image-2.png` and so on. Enable `commentImageViewer.promptForName` to enter `cart` as in the demo. Set `commentImageViewer.pasteFolder` to a different subfolder or use `.` for the source directory.
- **Moving images.** Rename or move an image or its parent folder in VS Code Explorer to update matching paths automatically. This works within one workspace folder. External moves do not trigger updates. Set `commentImageViewer.updateOnRename` to `false` to opt out.

## Resize and annotate

Click the pencil in the preview or put the cursor on the comment and run **Resize or Annotate Image** from the Command Palette.

- Drag the bottom-right handle in the image editor or set a percentage. **Apply** updates the preview scale in the comment.
- Draw a rectangle around the cart total, point to it with an arrow, or select **Text**, click the image and press **Enter** after typing. **Apply** saves a new PNG such as `cart-marked.png` and updates this comment. The original stays intact.

## Draw a diagram in a comment

Use `@mermaid` to preview a diagram offline without creating an image file.

```js
// @mermaid flowchart LR; Cart --> Checkout --> Paid
```

For multiple lines, comment every line and close the block with `@endmermaid`.

```js
// @mermaid
// flowchart LR
// Cart --> Checkout
// Checkout -->|Success| Paid
// Checkout -->|Failure| Retry
// @endmermaid
```

The renderer supports a subset of Mermaid flowcharts, sequence, class, state and ER diagrams. Use plain labels without HTML, links, actions or custom styles. Keep diagrams within 64 lines and 4,096 characters. Flowcharts and state diagrams allow up to 40 nodes and 64 edges. Hover over an invalid diagram for a hint.

## More room for code

Set `commentImageViewer.mode` to `hover` for previews only when you point at a comment, or `off` to hide them. The default `inline` mode uses native VS Code comment threads, which may appear in the Comments panel.

Press **F1** and type **Comment Image Viewer** to find these commands.

| Command | When to use it |
| --- | --- |
| **Resize or Annotate Image** | Open the image editor for the current comment. |
| **Toggle Image Previews** | Hide or restore previews across the current window. |
| **Open Image to the Side** | Open the original image in a second editor. |
| **Refresh Image Previews** | Reload an updated image or retry a missing path. |

## Comment syntax

Use your language's comment style. Markdown image links also work inside comments.

```python
# @img ../images/data flow.png 75%
# ![Data flow](../images/data%20flow.png)
```

```css
/* @img ./button states.webp 80% */
```

```html
<!-- @img ./layout.png -->
```

| Comment | Languages |
| --- | --- |
| `//` or single-line `/* … */` | JavaScript, TypeScript, JSX, TSX, C, C++, C#, Java, Kotlin, Dart, Rust, Go, Swift, PHP |
| `#` | Python, Ruby, R, shell scripts, YAML |
| `<!-- … -->` | HTML, XML, Vue, Svelte |
| `/* … */` | CSS |

## Settings and limits

- **Size** — Use 1% to 100% of the original image size. Omitting the percentage means 100%. Previews fit within `commentImageViewer.maxWidth` (420 px by default, adjustable from 48 to 1200 px) and 280 px in height.
- **Images** — Local PNG, JPEG, GIF and WebP files up to 5 MiB and 32 megapixels. Dimensions must be readable in the first 256 KiB. Annotated PNGs must also fit within 5 MiB.
- **Paths** — Keep images in the same workspace folder as the source. For a standalone file, use its directory or a subdirectory. Absolute paths, network paths and remote URLs are unsupported.
- **Large projects** — Inline previews cover the first 16 image or diagram comments per visible file. Files over 50,000 lines or 2 million characters use hover only. Rename updates check open files and up to 3,000 source files per workspace folder, skipping large files and common build and dependency directories during discovery.

**Image missing?** Hover over the comment to check the path or file type. For inline previews, enable editor commenting in VS Code and set the extension mode to `inline`.

[Report a problem](https://github.com/Strangekim/comment-image-viewer/issues) · [Source and development](https://github.com/Strangekim/comment-image-viewer/blob/4b28e5253158a337573d5d1fafb5e72055c11e03/docs/development.md) · [MIT license](https://github.com/Strangekim/comment-image-viewer/blob/4b28e5253158a337573d5d1fafb5e72055c11e03/LICENSE)
