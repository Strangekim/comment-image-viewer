# Comment Image Viewer

Keep a diagram or screenshot in view while you edit the code below it. VS Code reserves space for the preview. You can collapse it, inspect the original to the side, or use hover previews only.

## First preview

Open a trusted local project in VS Code 1.99 or newer. Save an image beside a source file and add a standalone comment. No blank lines are needed.

```js
// @img ./sample.png 60%
const value = "try editing this line";
```

The path is relative to the source file. An optional scale from 1% to 100% applies to the original dimensions. The default is 100%. Width and height limits still apply. Filenames can contain spaces. You can also use a Markdown image link in a comment.

```python
# ![Flow diagram](../images/flow%20diagram.png)
def route(vehicle):
    return vehicle.next_segment
```

```css
/* @img ./button states.webp 80% */
```

```html
<!-- @img ./layout.png 50% -->
```

## Add an image

- **Clipboard** — On a blank line in a saved file, paste a screenshot. If the clipboard also has text, choose **Paste As… → Insert Image Comment**. The edit creates a uniquely named image beside the source file and inserts its relative path.
- **File** — Drop a local image from the same workspace folder onto a blank line. Use the editor's drop selector to choose **Insert Image Comment** if necessary. This links the existing image without copying it.
- **Manual** — Type a directive on its own line. Previewing an existing comment never adds padding or changes source text. Keep the referenced image under version control if your teammates need it.

Paste and drop require a trusted local workspace folder. Automatic text paste, selections and multiple insertion points are left alone.

## Control previews

Run commands from the Command Palette under **Comment Image Viewer**.

| Command | Effect |
| --- | --- |
| Toggle Image Previews | Hide or restore all previews for this window |
| Open Image to the Side | Open the original image at the cursor in a neighboring editor |
| Refresh Image Previews | Reload local images and retry missing paths |

| Setting | Default | Options |
| --- | --- | --- |
| `commentImageViewer.mode` | `inline` | `inline`, `hover`, `off` |
| `commentImageViewer.maxWidth` | 420 | 48–1200 pixels |

Inline previews use VS Code's native comment threads and may appear in the Comments panel. Choose `hover` to avoid adding threads. If inline images are hidden, check that VS Code's editor commenting is enabled. The extension does not change your global editor settings.

## Supported files and limits

- `//` or single-line `/* … */` in JavaScript, TypeScript, JSX, TSX, C, C++, C#, Java, Kotlin, Dart, Rust, Go, Swift and PHP
- `#` in Python, Ruby, R, shell scripts and YAML
- `<!-- … -->` in HTML, XML, Vue and Svelte, plus `/* … */` in CSS
- Local PNG, JPEG, GIF and WebP files up to 5 MiB and 32 megapixels. The dimensions must be readable in the first 256 KiB. Previews fit within 280 pixels in height.
- Keep images inside the source's workspace folder. For a standalone file, use its directory or a subdirectory. Remote URLs, network paths and absolute paths are excluded.
- Inline mode considers the first 16 image directives per visible document. Files above 50,000 lines or two million characters use hover only. Hover over a reference to check a missing image or unsupported path.

## Development

Use Node.js 22 or newer. Run `npm ci`, `npm run test:unit`, then `npm test` in a graphical environment. On headless Linux use `xvfb-run -a npm test`. To try the extension, launch **Run Extension** with F5 and open `test/test.js`. Run `npm run vsix` for a local package.

[Report a problem](https://github.com/Strangekim/comment-image-viewer/issues) · [MIT license](https://github.com/Strangekim/comment-image-viewer/blob/main/LICENSE)
