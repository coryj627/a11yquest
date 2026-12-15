import { defineConfig } from '@playwright/test';
import base from './playwright.config.js';

// Native commands control the logged-in desktop. Keep them out of ordinary trials.
export default defineConfig({
  ...base,
  timeout: 180_000,
  projects: base.projects.filter(p => p.metadata.target === 'playwright').map(({ metadata }) => ({
    name: `voiceover-${metadata.revision}`,
    testMatch: 'voiceover.spec.js',
    metadata: { ...metadata, target: 'voiceover' },
    use: { headless: false, launchOptions: { args: ['--force-renderer-accessibility'] } },
  })),
});
