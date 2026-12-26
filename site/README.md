# Marketplace catalog site

The catalog lives at **/catalog/** under the public GitHub Pages site URL. For a project site at https://owner.github.io/repository/, open https://owner.github.io/repository/catalog/. All site links and assets use relative paths so they also work on a custom domain.

The UI follows the supplied Catalog design. It uses IBM Plex Sans and Mono, the dark and light palettes, a compact search toolbar, color-coded cards and filters, and static detail pages. The design export's sample data and browser runtime have been replaced with generated repository data and local assets.

## Build and preview

Run from this directory with Node.js 22 or newer and Git.

~~~sh
npm ci
npm test
npm run build -- --working-tree
npm run preview
~~~

Open http://127.0.0.1:4173/catalog/. This preview includes local changes and eligible untracked marketplace files. GitHub Actions uses `npm run build` to read regular files from the checked-out Git commit.

Working-tree preview links still point to the current commit on GitHub. Uncommitted documents may only be available in the preview. Set CATALOG_PREVIEW_PREFIX to /ai-marketplace to test the same output under a repository subpath.

Set `CATALOG_STABLE_REF` to a locally available Git ref or commit to preview the stable version on the SDD Engineering detail page. The public Pages build fetches the stable branch when it exists. After a stable promotion or rollback, dispatch **Marketplace catalog** from `main` to refresh the displayed stable version.

The generated site is in dist/catalog/. GitHub requires the workflow entry point in .github/workflows/catalog-pages.yml. The generator, UI, dependencies, and preview server live in this directory. See the [MVP specification](../docs/marketplace-pages-mvp.md) for artifact discovery and publication rules.

## Deploy publicly

The catalog, detail pages, search index, and supporting files are public once deployed.

1. In the public repository's **Settings → Pages**, set the publishing source to **GitHub Actions**. In **Settings → Environments**, allow deployment from `main` in the `github-pages` environment. [Configure the Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
2. Push or merge the catalog and workflow to `main`, or run **Marketplace catalog** manually from `main` if the files are already there. The workflow checks that Pages is public and uses GitHub Actions before deploying. Pull requests build and validate the catalog.
3. Open the deployment URL posted by the workflow, which ends in `/catalog/`. While signed out, open the catalog and a detail page, run a known search, and verify the search index URL loads.

GitHub Pages serves a single deployment per repository. If the destination already publishes a website, incorporate the generated `dist/catalog/` directory into that site's existing Pages artifact at `catalog/`. The standalone catalog workflow uploads the catalog tree, a root redirect to `catalog/`, and its Pages marker.
