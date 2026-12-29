// Only the observed build layout. Do not fetch arbitrary URLs, inspect the
// hydrated DOM, execute inline code or interpret the JS client manifest.
export async function declarations(parser, bytes, extended = false) {
  const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return parser.evaluate(({ markup, extended }) => {
    const template = document.createElement('template');
    template.innerHTML = markup;
    const root = template.content;
    if (root.querySelector('base')) throw Error('Unsupported base');
    const scripts = [...root.querySelectorAll('script[src]:not([nomodule])')]
      .filter(el => el instanceof HTMLScriptElement && !el.closest('noscript') &&
        ['', 'module', 'text/javascript', 'application/javascript'].includes(el.type))
      .map(el => el.getAttribute('src'));
    const styles = [...root.querySelectorAll('link[rel="stylesheet" i][href]:not([disabled])')]
      .filter(el => !el.closest('noscript')).map(el => el.getAttribute('href'));
    const preloads = [...root.querySelectorAll('link[rel~="preload" i][as="script" i][href]')]
      .filter(el => !el.closest('noscript')).map(el => el.getAttribute('href'));
    if (!extended) return { scripts, styles, preloads };
    const fonts = [...root.querySelectorAll('link[rel~="preload" i][as="font" i][href]')]
      .filter(el => !el.closest('noscript')).map(el => el.getAttribute('href'));
    const images = [...root.querySelectorAll('img')].map(el => {
      const matches = el.srcset.split(',').map(item => item.trim().split(/\s+/))
        .filter(([, density]) => density === '1x');
      if (el.sizes || matches.length !== 1 || matches[0].length !== 2) throw Error('Unsupported image');
      return matches[0][0];
    });
    const links = [...root.querySelectorAll('a[href^="/"]')].map(el => el.getAttribute('href'));
    const result = { scripts, styles, preloads, fonts, images, links };
    if (extended === 'router' || extended === 'host') {
      if (extended === 'host') {
        result.header = [...root.querySelectorAll('header nav a[href]')].map(el => el.getAttribute('href'));
      }
      result.pushes = [...root.querySelectorAll('script:not([src]):not([nomodule])')]
        .filter(el => el instanceof HTMLScriptElement && !el.closest('noscript') &&
          !el.hasAttribute('language') && ['', 'text/javascript', 'application/javascript'].includes(el.type) &&
          el.textContent.includes('__next_f')).map(el => el.textContent);
    }
    return result;
  }, { markup: html, extended });
}
