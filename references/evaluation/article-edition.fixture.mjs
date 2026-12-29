// #402. Synthetic magazine with the declaration mix from the #365 assessment.
// Its content, addresses, parameters and behaviors are independent examples.
import { journalFont } from './multipage-areas.fixture.mjs';

export const index = '/guides/';
export const trails = { heading: 'Forest trails', path: '/guides/forest-trails/' };
export const walks = { heading: 'Island walks', path: '/guides/island-walks/' };
export const external = [
  'https://type.example.org/print.css', 'https://static.example.org/grid.css',
  'https://static.example.org/theme.css', 'https://static.example.org/metrics.js',
];

export function edition({ versions = true, outside = true } = {}) {
  const files = new Map();
  const version = name => name + (versions ? '?v=12' : '');
  const style = url => '<link rel="stylesheet" media="screen" href="' + url + '">';
  const link = entry => '<a class="title" href="' + entry.path + '">' + entry.heading + '</a>';
  const head = '<meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    '<link rel="author" href="/editors/">' + style(version('/base.css')) +
    style(version('/layout.css')) + style(version('/type.css')) +
    (outside ? external.slice(0, 3).map(style).join('') : '') +
    '<script src="' + version('/edition.js') + '"></script>' +
    '<script src="' + version('/navigation.js') + '"></script>' +
    (outside ? '<script async src="' + external[3] + '"></script>' : '') +
    '<script>document.documentElement.classList.add("ready")</script>';
  function page(path, title, body) {
    files.set(path, '<!doctype html><html lang="en"><head><title>' + title + ' | Field notes</title>' +
      head + '</head><body><a href="#content">Skip to main content</a><header><nav aria-label="Primary">' +
      '<a href="/">Field notes</a><a class="title" href="/guides/">Guides</a></nav>' +
      '<form role="search"><label>Find a topic <input type="search"></label><button>Search</button></form></header>' +
      '<main id="content"><h1>' + title + '</h1>' + body + '</main>' +
      '<footer><a href="/editors/">Meet the editors</a></footer></body></html>');
  }
  page('/', 'Field notes', '<p>Read seasonal advice for exploring the outdoors.</p>');
  page(index, 'Guides', '<section><h2>In this issue</h2><ul><li>' + link(trails) + '</li><li>' +
    link(walks) + '</li></ul></section>');
  for (const entry of [trails, walks]) page(entry.path, entry.heading,
    '<article><p>Use the marked route and follow the return signs.</p><h2>Map key</h2>' +
    '<p>Blue markers show where two trails meet.</p></article>');
  files.set(version('/base.css'), 'body { margin: auto; max-width: 64ch; } h1 { color: #193950 }');
  files.set(version('/layout.css'), 'nav { display: flex; gap: 2em } .title { display: none }' +
    '.edition.navigation.ready .title { display: inline }');
  files.set(version('/type.css'), '@font-face { font-family: Journal; src: url("' + journalFont +
    '") format("woff2") } body { font: 1rem/1.5 Journal, sans-serif }');
  files.set(version('/edition.js'), 'if (location.pathname === "/") {' +
    'if (sessionStorage.length || localStorage.length || document.cookie) throw Error();' +
    'sessionStorage.setItem("edition", "current"); } document.documentElement.classList.add("edition");');
  files.set(version('/navigation.js'), 'document.documentElement.classList.add("navigation");');
  return files;
}

// #406. These are synthetic selectors. The catalog comes from the
// operator and is independent of the document under test.
export const selectors = ['https://type.example.org/theme?theme=type&edition=1',
  'https://static.example.org/theme?theme=grid&edition=2',
  'https://static.example.org/theme?theme=ink&edition=3',
  'https://static.example.org/client/load?edition=12'];
export const layout = '/layout.css?edition=1.2';
export const catalog = [...selectors.map((url, i) => [url, i === 3 ? 'script' : 'stylesheet']), [layout, 'stylesheet']];

export function selectedEdition() {
  const site = edition({ versions: false });
  for (const path of ['/', index, trails.path, walks.path]) {
    let html = site.get(path);
    external.forEach((url, i) => { html = html.replace(url, selectors[i]); });
    // Preserve the first incompatible declaration from the observation.
    const asyncScript = '<script async src="' + selectors[3] + '"></script>';
    html = html.replace(asyncScript, '').replace('<head>', '<head>' + asyncScript);
    if (path !== '/') html = html.replace('/layout.css', layout);
    site.set(path, html);
  }
  site.set(layout, site.get('/layout.css'));
  return site;
}
