// #398 and #400. In-memory documents, styles and JavaScript for the existing
// loopback harness. The installed book supplies one local font only.
export const home = { path: '/start.html', heading: 'Field journal' };
export const guides = { path: '/guides.html', heading: 'Guides' };
export const forest = { path: '/forest.html', heading: 'Forest trails' };
export const island = { path: '/island.html', heading: 'Island walks' };

export const journalFont = '/fonts/open-sans-v17-all-charsets-regular-2e3b1d34.woff2';
const chapters = { home, guides, forest, island };

export function journal({
  duplicates = false, first = '', second = '', routes = chapters, heading = routes.forest.heading,
} = {}) {
  const { home, guides, forest, island } = routes;
  const pages = new Map();
  const link = page => '<a href="' + (page.href ?? page.path) + '">' + page.heading + '</a>';
  function document(page, body) {
    pages.set(page.path, '<!doctype html><html lang="en"><title>Field journal</title>' +
      '<link rel="stylesheet" href="/journal.css"><script defer src="/journal.js"></script>' + body + '</html>');
  }
  document(home, '<header><nav aria-label="Primary">' + link(guides) + '</nav></header>' +
    '<main><h1>Field journal</h1></main>' + (duplicates ? '<footer>' + link(guides) + '</footer>' : ''));
  document(guides, '<header><nav aria-label="Primary">' + link(home) +
    (duplicates ? link(forest) + link(island) : '') + '</nav></header>' +
    '<main><h1>Guides</h1><ul></ul></main>');
  document(forest, '<main><article><h1>' + heading + '</h1></article></main>');
  document(island, '<main><article><h1>Island walks</h1></article></main>');
  pages.set('/journal.js', `
    const list = document.querySelector('ul');
    if (list) {
      list.innerHTML = '<li>${link(forest)}</li><li>${link(island)}</li>';
      const a = list.querySelector('a');
      ${second}
    } else if (document.querySelector('header')) {
      const a = document.querySelector('header a');
      ${first}
    }
  `);
  pages.set('/journal.css', `
    @font-face { font-family: Journal; src: url('${journalFont}') format('woff2') }
    body { font-family: Journal, sans-serif; margin: 2rem; }
    a { padding: .25rem; }
    li { margin: 1rem; }
  `);
  return pages;
}
