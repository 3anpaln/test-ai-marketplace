import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { discover, isPublicPath } from "./catalog.mjs";
import { encodePath, href, renderDetail, renderHome, renderMarkdown, textForSearch } from "./render.mjs";

const site = dirname(fileURLToPath(import.meta.url));
const root = dirname(site);
const preview = process.argv.includes("--working-tree");
const git = (...args) => execFileSync("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const revision = git("rev-parse", "HEAD").toString().trim();
const paths = preview
  ? new Set(git("ls-files", "--cached", "--others", "--exclude-standard", "-z").toString().split("\0").filter(Boolean)
    .filter((path) => {
      try {
        const target = join(root, path);
        const resolved = realpathSync(target);
        return relative(root, resolved).split("\\").join("/") === path && lstatSync(target).isFile();
      } catch (error) {
        if (error.code === "ENOENT") return false;
        throw error;
      }
    }))
  : new Set(git("ls-tree", "-r", "-z", "HEAD").toString().split("\0")
    .flatMap((record) => /^100(?:644|755) blob [0-9a-f]+\t([\s\S]+)$/.exec(record)?.[1] ?? []));

function read(path) {
  if (!paths.has(path)) throw new Error(path + ": expected a regular file in the repository snapshot");
  return preview ? readFileSync(join(root, path)) : git("show", revision + ":" + path);
}

function repositoryUrl() {
  if (process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY) {
    return process.env.GITHUB_SERVER_URL + "/" + process.env.GITHUB_REPOSITORY;
  }
  const remote = git("remote", "get-url", "origin").toString().trim();
  const url = new URL(remote.replace(/^git@([^:]+):/, "https://$1/"));
  return url.origin + url.pathname.replace(/\.git\/?$/, "").replace(/\/$/, "");
}

const repository = repositoryUrl();
const sourceUrl = (path) => repository + "/blob/" + revision + "/" + encodePath(path);
const entries = discover(paths, (path) => new TextDecoder("utf-8", { fatal: true }).decode(read(path)));
let stableRelease;
if (process.env.CATALOG_STABLE_REF) {
  const commit = git("rev-parse", "--verify", "--end-of-options", process.env.CATALOG_STABLE_REF + "^{commit}").toString().trim();
  const packageRoot = "plugins/sdd-engineering/";
  const manifestPath = packageRoot + ".claude-plugin/plugin.json";
  const claudeManifest = JSON.parse(git("show", commit + ":" + manifestPath));
  const codexManifest = JSON.parse(git("show", commit + ":" + packageRoot + "plugin.json"));
  if (claudeManifest.name !== "sdd-engineering" || codexManifest.name !== claudeManifest.name ||
      typeof claudeManifest.version !== "string" || !/^\d+\.\d+\.\d+$/.test(claudeManifest.version) ||
      codexManifest.version !== claudeManifest.version) {
    throw new Error("Stable SDD Engineering manifests disagree or have an invalid version");
  }
  stableRelease = { version: claudeManifest.version, url: repository + "/blob/" + commit + "/" + manifestPath };
}
const indexEntries = entries.map(({ id, type, name, title, summary, keywords, parent, version, clients, author, route, documents, catalogText }) => ({
  id, type, name, title, summary, keywords, parent, version, clients, author, route: encodePath(route),
  documents: [
    ...documents.map(({ path, body }) => ({ path, text: textForSearch(body) })),
    ...(catalogText ? [{ text: catalogText }] : []),
  ],
}));
const index = JSON.stringify({ revision, repository, entries: indexEntries });
const indexPath = "assets/index-" + createHash("sha256").update(index).digest("hex").slice(0, 16) + ".json";

const pages = new Map();
const media = new Map();
for (const entry of entries) {
  for (const [position, document] of entry.documents.entries()) {
    pages.set(document.path, { entry, anchor: position ? "document-" + position : "", prefix: position ? "doc-" + position + "-" : "" });
  }
  pages.set(entry.source, pages.get(entry.source) ?? { entry, anchor: "", prefix: "" });
  if (entry.type === "plugin") pages.set("plugins/" + entry.name, { entry, anchor: "", prefix: "" });
}

function renderDocument(entry, document, position) {
  const current = pages.get(document.path);
  return renderMarkdown(document, (target, image) => {
    if (!target || /[\u0000-\u0020\\]/.test(target)) return null;
    if (target.startsWith("#")) return image ? null : "#" + current.prefix + target.slice(1);
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//")) {
      return !image && /^(?:https?:\/\/|mailto:)/i.test(target) ? target : null;
    }
    const [, rawPath, suffix] = /^([^?#]*)(.*)$/.exec(target);
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      return null;
    }
    if (/[\u0000-\u001f\\]/.test(decoded)) return null;
    const path = posix.normalize(posix.join(posix.dirname(document.path), decoded)).replace(/\/$/, "");
    if (path === ".." || path.startsWith("../") || decoded.startsWith("/")) return null;
    if (image) {
      if (!entry.mediaRoot || !path.startsWith(entry.mediaRoot + "/") || !isPublicPath(path) ||
        !paths.has(path) || !/\.(?:png|jpe?g|gif|webp)$/.test(path)) return null;
      const destination = "media/" + path;
      media.set(destination, read(path));
      return href(entry.route, destination);
    }
    const page = pages.get(path);
    if (page) {
      const link = page.entry.route === entry.route ? "./" : href(entry.route, page.entry.route);
      const hash = suffix.indexOf("#");
      if (hash !== -1) return link + suffix.slice(0, hash + 1) + page.prefix + suffix.slice(hash + 1);
      return link + suffix + (page.anchor ? "#" + page.anchor : "");
    }
    if (paths.has(path)) return sourceUrl(path) + suffix;
    if ([...paths].some((file) => file.startsWith(path + "/"))) return repository + "/tree/" + revision + "/" + encodePath(path) + suffix;
    throw new Error(document.path + ": broken repository link " + target);
  }, position ? "doc-" + position + "-" : "");
}

const files = new Map([
  [indexPath, index],
  ["index.html", renderHome({ repository, revision, index: indexPath, entries })],
]);
for (const entry of entries) {
  files.set(entry.route + "index.html", renderDetail({
    entry, entries, repository, revision, sourceUrl, renderDocument,
    stableRelease: entry.id === "plugin:sdd-engineering" ? stableRelease : undefined,
  }));
}

const dist = join(site, "dist");
const output = join(dist, "catalog");
mkdirSync(dist, { recursive: true });
if (realpathSync(dist) !== join(realpathSync(site), "dist")) throw new Error("Output directory must be inside site/");
try {
  if (lstatSync(output).isSymbolicLink() || realpathSync(output) !== join(realpathSync(dist), "catalog")) {
    throw new Error("Catalog output directory must be inside site/dist/");
  }
  rmSync(output, { recursive: true });
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
mkdirSync(join(output, "assets", "files"), { recursive: true });
for (const [path, data] of [...files, ...media]) {
  const target = join(output, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}
for (const asset of ["theme.js", "catalog.css"]) {
  copyFileSync(join(site, "ui", asset), join(output, "assets", asset));
}
copyFileSync(join(site, "ui", "app.mjs"), join(output, "assets", "app.js"));
copyFileSync(join(site, "search.mjs"), join(output, "assets", "search.js"));

const fontStyles = [];
for (const [font, weights] of [["ibm-plex-sans", [400, 500, 600, 700]], ["ibm-plex-mono", [400, 500, 600]]]) {
  const source = join(site, "node_modules", "@fontsource", font);
  copyFileSync(join(source, "LICENSE"), join(output, "assets", font + "-LICENSE.txt"));
  for (const subset of ["latin", "cyrillic"]) {
    for (const weight of weights) {
      const style = readFileSync(join(source, subset + "-" + weight + ".css"), "utf8");
      fontStyles.push(style);
      for (const [, file] of style.matchAll(/\.\/files\/([a-z0-9-]+\.(?:woff2|woff))/g)) {
        copyFileSync(join(source, "files", file), join(output, "assets", "files", file));
      }
    }
  }
}
writeFileSync(join(output, "assets", "fonts.css"), fontStyles.join("\n"));
writeFileSync(join(dist, ".nojekyll"), "");
writeFileSync(join(dist, "index.html"), [
  '<!doctype html><html lang="en"><head><meta charset="utf-8">',
  '<meta http-equiv="refresh" content="0;url=./catalog/"><title>Marketplace Catalog</title>',
  '</head><body><a href="./catalog/">Open the catalog</a></body></html>\n',
].join(""));
console.log("Generated " + entries.length + " catalog entries in site/dist/catalog (" + (preview ? "working tree" : revision.slice(0, 7)) + ").");
