// Synthetic module registrations shared by #259 and #261.
import { start } from '../playwright/document-transport.mjs';

export const brief = { url: start, brief: 'Go to Field guides using the header navigation' };
export const path = 'static/release/chunks/guide.js';
export const child = '/_next/' + path;
export const file = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
  fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
export const registration = body => '(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push([' +
  '"object"==typeof document?document.currentScript:void 0,' + body + ']);';
export const row = (source, id) =>
  't=>{t.v(s=>Promise.all(["' + source + '"].map(x=>t.l(x))).then(()=>s(' + id + ')))}';
export const runtime = `
if (localStorage.length || sessionStorage.length || document.cookie) document.querySelector("nav").remove();
sessionStorage.seen = "1";
const factories = new Map();
globalThis.TURBOPACK = { push([script, ...entries]) {
  for (let i = 0; i < entries.length;) {
    const start = i;
    while (typeof entries[i] === "number") i++;
    for (let k = start; k < i; k++) factories.set(entries[k], entries[i]);
    i++;
  }
} };
function insert(address) {
  const script = document.createElement("script");
  script.src = address;
  document.head.appendChild(script);
  return new Promise(() => {});
}
const base = innerWidth < 100 ? "/other/" : "/_next/";
function dispatch(input) { return insert(base + input); }
const tools = {
  v(fn) { this.next = fn; },
  r(key) { factories.get(key)(this); return this.next; }
};
function run(key) { return this.r(key); }
tools.l = function(file) { return dispatch(file); };
tools.A = function(id) { return this.r(id)(run.bind(this)); };
`;

export function fixture() {
  return {
    '/runtime.js': file(runtime),
    '/table.js': file(registration('52,' + row(path, 73) + ',53,' + row('static/release/chunks/other.js', 74))),
    '/caller.js': file(registration('41,t=>{t.A(52)},42,43,()=>{}')),
    '/start.js': file('if(innerWidth<1000)tools.r(41);else import("' + child + '");'),
    [child]: file(registration('73,()=>{return 1}')),
  };
}

export const startup = ['/runtime.js', '/table.js', '/caller.js', '/start.js'];
export const second = '/_next/static/release/chunks/other.js';

export function build() {
  const scripts = fixture();
  scripts['/runtime.js'].body = scripts['/runtime.js'].body.replace('return new Promise(() => {});',
    'return new Promise(resolve => {script.onload=resolve});');
  scripts['/start.js'] = file('if(innerWidth < 600) insert("/other.js"); else tools.r(41)');
  scripts[child] = file(registration(`73,()=>{
    const a = document.createElement("a");
    a.href = "/article";
    a.textContent = "Field guides";
    if (innerWidth < 1000) a.onclick = e => {e.preventDefault();location.assign("/other")};
    document.querySelector("nav").appendChild(a);
  }`));
  const body = '<!doctype html><title>Atlas</title><body><header><nav></nav></header>' +
    startup.map(src => '<script src="' + src + '"></script>').join('');
  return { body, scripts, article: '<h1>Field guides</h1>' };
}

export function pairBuild() {
  const site = build();
  const files = site.scripts;
  files['/caller.js'] = file(registration('41,t=>{if(innerWidth>=1000)t.A(52);else t.A(53)}'));
  // Both layouts must follow the same link. Disable the redirect control
  // from the separate single-file comparison for these two widths.
  files[child].body = files[child].body.replace('innerWidth < 1000', 'innerWidth < 700');
  files[second] = file(files[child].body.replace('73,', '74,'));
  return site;
}

// The alternate branch asks for exactly the same file through a computed
// argument. The browser call position must disqualify it before a read.
export function mixedCaller(extra = 14) {
  const unresolved = Array.from({ length: extra }, (_, i) =>
    'if(innerWidth===' + (1150 + i) + '){t.A(50+2);return}').join('');
  return file(registration('41,t=>{' + unresolved + 'if(innerWidth>=1000)t.A(52);else t.A(53)}'));
}

export function preloadBuild(target = '/start.js') {
  const site = pairBuild();
  site.body = site.body.replace('<body>', '<link rel="preload" as="script" href="' + target + '"><body>');
  return site;
}

// #293. Synthetic allocations reproduce the aggregate counts only.
export const workerSizes = [145000, 145000, 145000, 145000, 133136, 228714, 182968];
export function denseRegistration(count, offset = 1000) {
  return registration(Array.from({ length: count }, (_, k) =>
    (k + offset) + ',t=>{const value=' + k + ';return [value,value+1]}').join(','));
}

export function duplicateFixture(unusedId = 74) {
  const site = preloadBuild();
  const files = site.scripts;
  const keys = [53, 54, 55, 56, 57];
  const rows = keys.map(key => key + ',' + row('static/release/chunks/group-' + key + '.js', key + 21));
  const calls = keys.map(key => 't.A(' + key + ')').join(';');
  files['/table.js'] = file(registration('52,' + row(path, 73) + ',58,' + row(second.slice(7), unusedId)));
  files['/caller.js'] = file(registration(['41,t=>{if(innerWidth<100)t.A(58);else t.A(52);' +
    'if(innerWidth>900){' + calls + '}else{' + calls + '}}', ...rows].join(',')));
  files['/start.js'] = file('addEventListener("load",()=>tools.r(41))' + ' '.repeat(65537));
  return site;
}

export function positionFixture(unusedId = 79) {
  const site = duplicateFixture(unusedId);
  site.scripts['/runtime.js'].body += '\naddEventListener("load",()=>tools.r(41))';
  site.scripts['/start.js'] = file(registration('42,()=>{}').padEnd(65537));
  return site;
}
