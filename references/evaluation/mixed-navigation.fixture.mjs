// #249. Generate two disposable applications. Only the Next.js link
// behavior changes. The paths, labels, order and visible HTML stay fixed.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [root, variant] = process.argv.slice(2);
assert(root && ['original', 'rotated'].includes(variant));
mkdirSync(root);
const app = join(root, 'app');
mkdirSync(app);
writeFileSync(join(root, 'package.json'), JSON.stringify({
  name: 'offline-mixed-navigation', private: true,
  dependencies: { next: '16.5.1', react: '19.3.1', 'react-dom': '19.3.1' },
}));
const types = [
  (href, label) => '<a href="' + href + '">' + label + '</a>',
  (href, label) => '<Link href="' + href + '">' + label + '</Link>',
  (href, label) => '<Link href="' + href + '" prefetch={false}>' + label + '</Link>',
];
if (variant === 'rotated') types.push(types.shift());
const links = ['Coast', 'Forest', 'Desert'].map((label, i) => {
  const name = label.toLowerCase();
  mkdirSync(join(app, name));
  writeFileSync(join(app, name, 'page.jsx'),
    'export default function Page() { return <h1>' + label + ' guide</h1> }');
  return types[i]('/' + name, label);
});
writeFileSync(join(app, 'page.jsx'), 'export default function Page() { return <h1>Field guides</h1> }');
writeFileSync(join(app, 'layout.jsx'), [
  'import Link from "next/link";',
  'export default function Layout({ children }) {',
  '  return <html lang="en"><body><header><nav>',
  ...links,
  '  </nav></header><main>{children}</main></body></html>',
  '}',
].join('\n'));
