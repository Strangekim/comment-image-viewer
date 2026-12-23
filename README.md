# Comment Image Viewer

Keep a diagram, screenshot or reference image next to the code it explains. Add one `@img` comment and VS Code makes room for the image below it. Type on the very next line, even with multiple cursors.

![VS Code demo showing an image comment, editing the line below, resizing the preview and toggling it off and on](https://raw.githubusercontent.com/Strangekim/comment-image-viewer/e705fdd627527eeb32ada0972c3722c9b4bf8679/docs/images/preview.gif)

[한국어 사용법](https://github.com/Strangekim/comment-image-viewer/blob/main/docs/ko.md) · [Download the example image](https://raw.githubusercontent.com/Strangekim/comment-image-viewer/e705fdd627527eeb32ada0972c3722c9b4bf8679/docs/images/echo.png) · [What's new in 0.1.0](https://github.com/Strangekim/comment-image-viewer/blob/main/CHANGELOG.md)

## Try it in a minute

1. Open a trusted local folder in VS Code 1.99 or later.
2. Save [echo.png](https://raw.githubusercontent.com/Strangekim/comment-image-viewer/e705fdd627527eeb32ada0972c3722c9b4bf8679/docs/images/echo.png) and a file named `delay.js` in the same folder.
3. Paste these lines into `delay.js`. Change `100%` to `65%` to shrink the waveform.

```js
// @img ./echo.png 100%
const delayMs = 250;
const feedback = 0.45;
const mix = 0.35;
```

The preview takes up space in the editor without inserting blank lines into your file. Collapse it with the arrow in the preview header. Commit the image alongside the code so your teammates can see it too.

## Add your own image

| Start with | What to do |
| --- | --- |
| A screenshot on the clipboard | Paste on a blank line in a saved file. If VS Code offers several formats, choose **Paste As… → Insert Image Comment**. The image is saved beside your file with a unique name. |
| An image in the project | Drop a single image onto a blank line and choose **Insert Image Comment**. The comment points to the existing file. |
| A path you know | Write `@img` on its own comment line. Paths are relative to the source file. Spaces are fine. |

Paste and drop need a trusted local workspace folder. If your clipboard also contains text, normal paste keeps the text. Use **Paste As…** to select the image.

## More room for code

Set **Comment Image Viewer › Mode** to `hover` to show the image only when you point at its comment. This keeps the editor compact and leaves the Comments panel clear.

![VS Code showing the waveform in a popup over its image comment in hover mode](https://raw.githubusercontent.com/Strangekim/comment-image-viewer/e705fdd627527eeb32ada0972c3722c9b4bf8679/docs/images/hover.png)

Press **F1** and type **Comment Image Viewer** to find these commands.

| Command | When to use it |
| --- | --- |
| **Toggle Image Previews** | Hide or restore previews across the current window. |
| **Open Image to the Side** | Put the cursor on the comment to open the original in a second editor. |
| **Refresh Image Previews** | Reload an updated image or retry a missing path. |

## Comment syntax

Use the comment style of the file you are editing. Markdown image links also work inside comments.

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

- **Display** — `commentImageViewer.mode` accepts `inline` (default), `hover` or `off`. Inline previews use native VS Code comment threads and can appear in the Comments panel.
- **Size** — Use 1% to 100% of the original size. Omit the percentage for 100%. Previews fit within `commentImageViewer.maxWidth` (420 px by default, adjustable from 48 to 1200 px) and 280 px in height.
- **Images** — Local PNG, JPEG, GIF and WebP files up to 5 MiB and 32 megapixels. Dimensions must be readable in the first 256 KiB.
- **Paths** — Keep images in the same workspace folder as the source. For a standalone file, use its directory or a subdirectory. Absolute paths, network paths and remote URLs are unsupported.
- **Large files** — The first 16 image comments per visible file get inline previews. Files over 50,000 lines or 2 million characters use hover only.

**Image missing?** Hover over the comment to check the path or file type. For inline previews, check that VS Code's editor commenting is enabled and the extension mode is `inline`. If you used an older version, your existing `// @img ./file.png 60%` comments still work.

[Report a problem](https://github.com/Strangekim/comment-image-viewer/issues) · [Source and development](https://github.com/Strangekim/comment-image-viewer/blob/main/docs/development.md) · [MIT license](https://github.com/Strangekim/comment-image-viewer/blob/main/LICENSE)
