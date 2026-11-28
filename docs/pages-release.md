# Publish Silicon Lab on GitHub Pages

The public entry is [Wire Explainers](https://whksoup.github.io/silicon-lab/). Each exercise uses a fragment such as `#feedback`. The Components introduction lives at `components.html` and the public inverter at `inverter.html`. The launcher keeps its original filenames and routes.

## Preview a revision

From the repository root, build into an empty directory. The builder accepts only the listed front-end assets and `diagram.json`. It omits the scene review and tutor controls and scripts. The Layer notebook’s material guide works in both editions.

```sh
python scripts/build_pages.py .pages-preview/silicon-lab
python -m http.server 8766 --bind 127.0.0.1 --directory .pages-preview
```

Open [the project-path preview](http://127.0.0.1:8766/silicon-lab/). Use the same host and port between revisions to exercise existing browser storage. For another build, choose a fresh destination or remove only the previous generated site. The workflow builds in an empty runner directory.

## Verify before publishing

Run the model tests with Node 20 or later. For the browser suite, install Playwright and Chromium in a test environment. The workflow pins Playwright and sets `NODE_PATH` when installing outside the checkout. The optional `CHROME_PATH` and `NODE` environment variables select an existing Chromium executable and Node executable.

```sh
node --test tests/workshop.test.cjs
python tests/verify_pages.py
node tests/workshop-browser.cjs
```

The browser suite builds a temporary project site, runs a loopback launcher with a disposable SQLite file, and exercises both in fresh Chrome contexts. It tests navigation, all ten teacher links, new and returning learners, scene controls, the diagram download, and absence of local API calls in the published lessons. It also swaps actual board implementations at the same URL and storage origin. The initial reference revision is `56e0cc0`, the original launcher. To compare with a later release, fetch its commit and set `PAGES_BASELINE` to its full SHA. The older launcher understands saved feedback runs and reusable components. Its transient signal history starts over on reload.

The companion workshop browser suite wires and demonstrates each objective with touch input. It uses installed Chrome by default. Set `CHROME_CHANNEL=chromium` to use Playwright’s Chromium installation, as CI does.

Use the project-path build of the proposed commit on a physical iPhone in Safari and a physical Android phone in Chrome. Record the SHA and device results with the release decision. Exercise a fresh teacher link, wire the starter, flip a switch, reload, return through **Continue**, and open and return from each standalone lesson. For a Wi-Fi preview, serve the same generated directory with `--bind` set to the computer’s LAN address and open that address on the phone. HTTPS supports the clipboard API. On plain LAN HTTP, check the selectable exercise-link fallback.

## Publish a selected commit

1. Put the reviewed implementation and workflow on `main`. Confirm the automatic checks pass. In the repository’s **Settings → Pages → Build and deployment**, select **GitHub Actions**. The workflow uses the built-in token and the `github-pages` environment. Learners need no GitHub account. [GitHub Pages workflow configuration](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
2. In **Actions → Silicon Lab Pages → Run workflow**, choose `main`, enter the full 40-character SHA tested on both phones, and confirm the physical-device results. The workflow checks that the selected commit belongs to `main`, verifies that checkout and uploads its public build. Push and pull request runs stop after testing.
3. Wait for deployment and the anonymous byte comparison of the root and every published file. Record the published SHA and successful run URL. Open the public entry in a fresh browser, follow a copied exercise link, refresh, and check the module picker, legacy redirects and a diagram download on the live origin.

For an owner-approved phone-check deferral, set the repository Actions variable `PAGES_DEVICE_CHECK_DEFERRAL_SHA` to the selected full SHA and leave the physical-device confirmation unchecked. The run records the deferral in its summary and still runs the full automated suite. Delete the variable after the run validates the revision to restore the usual gate.

## Roll back

Run the same workflow on `main` with the full SHA of a previously verified Pages release. It rebuilds that revision and republishes it to the same site. The revision must contain the Pages builder and pass its checks. The original pre-Pages launcher is a storage compatibility reference. The first release establishes the first deployable rollback SHA.

After a rollback, revisit a saved board in the same browser and verify its wiring, component pins and saved feedback runs. A bookmark continues to use the same origin and exercise fragment. A private browsing session, another browser or the loopback launcher has separate storage.
