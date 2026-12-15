import { defineConfig } from '@playwright/test';

// Workers reload this file. Inherit one start time so traces stay with their
// report and Playwright only cleans the current invocation's artifacts.
process.env.ILTS04_STARTED_AT ??= new Date().toISOString();
const start = new Date(process.env.ILTS04_STARTED_AT);
const run = `results/${start.toISOString().replaceAll(':', '-')}`;

export default defineConfig({
  testMatch: 'story-pitch.spec.js',
  workers: 1,
  retries: 0,
  use: {
    browserName: 'chromium',
    locale: 'en-US',
    viewport: { width: 1280, height: 720 },
  },
  outputDir: `${run}/artifacts`,
  reporter: [
    ['list', { printSteps: true }],
    ['json', { outputFile: `${run}/report.json` }],
  ],
});
