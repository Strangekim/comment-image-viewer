# Development

Use Node.js 22 or newer. Install dependencies with `npm ci`, then run `npm run test:unit` and `npm test`. On headless Linux, use `xvfb-run -a npm test`. Launch **Run Extension** with F5 and open `test/test.js` to edit a file with a preview.

Run `npm run vsix` to create a local package. Run `node test/verify-install.cjs` to install the package in a temporary profile and check the installed version. On headless Linux, prefix this command with `xvfb-run -a`.

CI runs the layout check on Linux using a virtual display. Pull requests and release builds also run the editor tests on Windows and macOS. See the [published baseline](marketplace-baseline.md) and [release procedure](publishing.md).

The [demo](images/preview.gif) uses [cart.png](images/cart.png). The Marketplace README pins its media URLs to the commit containing those files. When replacing a screenshot, commit the asset before updating the URL. Documentation images stay out of the VSIX.
