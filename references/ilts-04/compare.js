import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compare } from './comparison.js';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: npm run compare -- results/<replay timestamp>');

const report = JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8'));
const artifacts = join(directory, 'artifacts');
const runs = readdirSync(artifacts, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => JSON.parse(readFileSync(join(artifacts, entry.name, 'evidence.json'), 'utf8')))
  .sort((a, b) => a.run - b.run);

// Playwright lists unselected projects too, with their default repeat count.
// Older single-project evidence predates named projects.
const projects = report.config.projects;
const name = runs[0]?.project;
const project = name === undefined && projects.length === 1
  ? projects[0] : projects.find(p => p.name === name);
if (!project || runs.some(run => run.project !== name)
    || runs.length !== project.repeatEach || report.stats.expected !== runs.length
    || report.errors.length || report.stats.unexpected || report.stats.flaky || report.stats.skipped) {
  throw new Error('Incomplete replay series. Inspect the individual results in report.json.');
}

// Keep browser content out of the console. A difference is an observation, not a verdict.
for (const { run, captureMs, differences } of compare(runs)) {
  const changes = differences.map(d => `${d.checkpoint} (${d.changed.join(', ')})`);
  const summary = run === 1 ? 'baseline' : changes.join(', ') || 'no differences from replay 1';
  console.log(`Replay ${run}: ${captureMs.toFixed(1)} ms capture, ${summary}`);
}
