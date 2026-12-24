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
