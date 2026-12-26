import { Marked, Renderer } from "marked";
import { posix } from "node:path";

export const labels = {
  plugin: ["Plugin", "Plugins"],
  skill: ["Skill", "Skills"],
  agent: ["Agent", "Agents"],
  doc: ["Documentation", "Docs & examples"],
};

export function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

export const encodePath = (path) => path.split("/").map(encodeURIComponent).join("/");
export const href = (from, to) => {
  const relative = posix.relative(from || ".", to);
  return encodePath(relative) + (to.endsWith("/") ? "/" : "");
};
const e = escape;

export function textForSearch(body) {
  return body.replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function renderCopyableCode(text, label) {
  const accessibleName = label ? ' aria-label="' + e(label) + '"' : "";
  return '<div class="code-block"><pre><code>' + e(text) +
    '</code></pre><button type="button" data-copy-code' + accessibleName + '>Copy</button></div>\n';
}

export function renderMarkdown(document, resolveUrl, prefix) {
  if (!document.path.endsWith(".md")) return "<pre>" + e(document.body) + "</pre>";
  const renderer = new Renderer();
  const seen = new Map();
  renderer.html = () => "";
  renderer.heading = function ({ tokens, depth, text }) {
    const base = slug(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const anchor = prefix + base + (count ? "-" + count : "");
    const level = Math.max(2, depth);
    return "<h" + level + ' id="' + e(anchor) + '">' + this.parser.parseInline(tokens) + "</h" + level + ">\n";
  };
  renderer.link = function ({ href: target, title, tokens }) {
    const text = this.parser.parseInline(tokens);
    const url = resolveUrl(target, false);
    return url ? '<a href="' + e(url) + '"' + (title ? ' title="' + e(title) + '"' : "") + ">" + text + "</a>" : text;
  };
  renderer.image = ({ href: target, text, title }) => {
    const url = resolveUrl(target, true);
    return url ? '<img src="' + e(url) + '" alt="' + e(text) + '"' +
      (title ? ' title="' + e(title) + '"' : "") + ' loading="lazy">' : e(text);
  };
  renderer.code = ({ text }) => renderCopyableCode(text);
  return new Marked({ renderer, gfm: true }).parse(document.body);
}

export function slug(text) {
  return text.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim().replace(/\s+/g, "-") || "section";
}

const searchField = (id, action, placeholder, value = "") => '<form class="search-form" action="' + e(action) +
  '" role="search"><label class="sr-only" for="' + id + '">Search the catalog</label><span class="search-icon" aria-hidden="true">' +
  '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8.5" cy="8.5" r="4.7"/><path d="m12 12 4 4"/></svg>' +
  '</span><input id="' + id + '" name="q" type="search" value="' + e(value) + '" placeholder="' + e(placeholder) +
  '" autocomplete="off" enterkeyhint="search"><button type="submit" class="search-submit" aria-label="Search">↵</button></form>';

function shell({ title, repository, revision, base, content, index }) {
  const home = base || "./";
  const indexAttribute = index ? ' data-index="' + e(index) + '"' : "";
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="color-scheme" content="dark light"><title>' + e(title) + '</title><link rel="stylesheet" href="' + base +
    'assets/catalog.css"><script src="' + base + 'assets/theme.js"></script><script type="module" src="' +
    base + 'assets/app.js"></script></head><body data-home="' + home + '"' + indexAttribute + '>' +
    '<a class="skip" href="#main">Skip to content</a><header class="topbar"><a class="brand" data-home-link href="' + home + '">' +
    '<span class="brand-mark" aria-hidden="true">◆</span><span>Catalog</span><small>' + e(repository.split("/").at(-1)) + '</small></a>' +
    searchField("top-search", home, "Search the catalog…") +
    '<button class="shortcut" type="button" data-open-search aria-label="Open search" title="Ctrl or ⌘ + K"><kbd>⌘K</kbd></button>' +
    '<button class="theme-toggle" type="button" data-theme-toggle aria-label="Toggle theme">◐</button>' +
    '<a class="top-github" href="' + e(repository) + '">GitHub <span aria-hidden="true">↗</span></a></header>' + content +
    '<footer class="footer"><a href="' + e(repository) + '">GitHub ↗</a><a class="revision" href="' + e(repository + "/tree/" + revision) +
    '">' + e(revision.slice(0, 7)) + '</a></footer><dialog id="search-dialog" aria-label="Quick search">' +
    '<div class="dialog-title"><strong>Search the catalog</strong><button type="button" data-close-search aria-label="Close search">×</button></div>' +
    searchField("dialog-search", home, "Artifact name or task description…") +
    '</dialog><div class="sr-only" id="feedback" role="status"></div></body></html>\n';
}

function renderMarketplaceSetup(repository) {
  const url = new URL(repository);
  const source = url.hostname === "github.com" ? url.pathname.slice(1) : repository;
  const commands = [["Claude Code", "claude"], ["Codex", "codex"]].map(([client, cli]) =>
    '<div class="setup-client"><h3>' + client + '</h3>' +
    renderCopyableCode(cli + " plugin marketplace add " + source, "Copy " + client + " command") + '</div>'
  ).join("");
  return '<section class="marketplace-setup" id="add-marketplace" aria-labelledby="setup-heading">' +
    '<h2 id="setup-heading">Add the marketplace</h2><p>Run the command for your client once in a terminal.</p>' +
    '<div class="setup-grid">' + commands + '</div></section>';
}

export function renderHome({ repository, revision, index, entries }) {
  const types = Object.entries(labels);
  const stats = types.map(([type, [, plural]]) => '<a class="stat" data-type="' + type + '" href="?type=' + type +
    '"><strong>' + entries.filter((entry) => entry.type === type).length + '</strong><span><i class="dot"></i>' + e(plural) + '</span></a>').join("");
  const filters = [["all", "All"], ...types.map(([type, [, plural]]) => [type, plural])].map(([type, label]) =>
    '<a class="filter" data-type="' + type + '" href="' + (type === "all" ? "./" : "?type=" + type) +
    '">' + (type === "all" ? "" : '<i class="dot"></i>') + '<span>' + e(label) + '</span><small data-count></small></a>').join("");
  const content = '<main id="main" class="catalog">' +
    '<section class="hero" id="hero"><p class="eyebrow">Marketplace · Plugins · Skills · Agents</p>' +
    '<h1>Find the right artifact</h1><p class="hero-copy">Search by name or task, then open the instructions to get started.</p>' +
    searchField("hero-search", "./", 'Try "review a Git diff"') +
    '<div class="chips"><a href="?q=review+changes">#review changes</a><a href="?q=git+diff">#git diff</a>' +
    '<a href="?q=install">#install</a></div></section>' +
    renderMarketplaceSetup(repository) +
    '<nav class="stats" id="stats" aria-label="Browse by type">' + stats + '</nav>' +
    '<div class="catalog-layout"><aside class="filters"><div class="filter-head"><h2>Filters</h2>' +
    '<a href="./" id="reset-type">Reset</a></div><nav aria-label="Artifact type" id="filters">' + filters + '</nav></aside>' +
    '<section class="results" aria-labelledby="results-heading"><div class="result-heading"><div>' +
    '<h2 id="results-heading">Artifacts</h2><p id="result-count" role="status"></p></div>' +
    '<label class="sort">Sort by <select id="sort"><option value="relevance">Relevance</option>' +
    '<option value="name">Name</option></select></label></div>' +
    '<div id="results"><p>Loading catalog…</p></div><nav id="pagination" aria-label="Result pages"></nav>' +
    '<noscript><p>Search requires JavaScript. You can still browse the artifacts below.</p><ul>' +
    entries.map((entry) => '<li><a href="' + e(href("", entry.route)) + '">' + e(entry.title) + '</a></li>').join("") +
    '</ul></noscript></section></div></main>';
  return shell({ title: "Marketplace Catalog", repository, revision, base: "", content, index });
}

export function renderDetail({ entry, entries, repository, revision, sourceUrl, renderDocument, stableRelease }) {
  const base = "../".repeat(entry.route.split("/").length - 1);
  const parent = entries.find(({ id }) => id === entry.parent);
  const children = entries.filter(({ parent }) => parent === entry.id);
  const badge = (text) => '<span class="badge" data-type="' + entry.type + '">' + e(text) + '</span>';
  const breadcrumb = '<nav class="breadcrumb" aria-label="Breadcrumb"><a data-catalog-back href="' + base + '">← Catalog</a>' +
    (parent ? ' <span>/</span> <a href="' + e(href(entry.route, parent.route)) + '">' + e(parent.title) + '</a>' : "") + '</nav>';
  const contents = children.length ? '<section class="detail-section"><h2>Included in this plugin</h2><div class="component-grid">' +
    children.map((child) => '<a class="component" href="' + e(href(entry.route, child.route)) + '">' +
      '<span class="badge" data-type="' + child.type + '">' + labels[child.type][0] + '</span> <strong>' + e(child.title) + '</strong>' +
      (child.summary ? '<span class="component-summary">' + e(child.summary) + '</span>' : "") + '</a>').join("") + '</div></section>' : "";
  const docs = entry.documents.map((document, position) => {
    const id = position ? "document-" + position : "instructions";
    const title = entry.type === "plugin" || position ? posix.basename(document.path) :
      entry.type === "doc" ? "Documentation" : "Instructions";
    return '<section id="' + id + '" class="detail-section"><h2>' + e(title) + '</h2><div class="prose">' +
      renderDocument(entry, document, position) + '</div></section>';
  }).join("");
  const content = '<main id="main" class="detail" data-type="' + entry.type + '">' + breadcrumb +
    '<div class="detail-heading"><span class="detail-icon" aria-hidden="true">' +
    ({ plugin: "◆", skill: "✦", agent: "◇", doc: "▤" })[entry.type] + '</span><div><div class="detail-title"><h1>' +
    e(entry.title) + '</h1>' + badge(labels[entry.type][0]) +
    (entry.version ? badge((stableRelease ? "Published " : "") + "v" + entry.version) : "") +
    (stableRelease ? '<a class="badge" data-type="plugin" href="' + e(stableRelease.url) + '">Stable v' +
      e(stableRelease.version) + '</a>' : "") + '</div>' +
    (entry.summary ? '<p>' + e(entry.summary) + '</p>' : "") +
    '<div class="detail-meta">' + [entry.author, entry.clients?.join(" · ")].filter(Boolean).map(e).join(" · ") + '</div></div></div>' +
    '<div class="detail-actions"><a class="primary" href="' + e(sourceUrl(entry.source)) + '">View on GitHub ↗</a>' +
    (entry.documents.length ? '<a class="secondary" href="#instructions">Documentation ↓</a>' : "") + '</div>' +
    contents + docs + '</main>';
  return shell({ title: entry.title + " · Marketplace Catalog", repository, revision, base, content });
}
