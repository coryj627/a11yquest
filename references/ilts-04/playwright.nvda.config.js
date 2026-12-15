import { defineConfig } from '@playwright/test';
import base from './playwright.config.js';

// Only this opt-in configuration may send keys to a Windows desktop.
export default defineConfig({
  ...base,
  timeout: 180_000,
  projects: base.projects.filter(p => p.metadata.target === 'playwright').map(({ metadata }) => ({
    name: `nvda-${metadata.revision}`, testMatch: 'nvda.spec.js',
    metadata: { ...metadata, target: 'nvda' },
    use: { headless: false, launchOptions: { args: ['--force-renderer-accessibility'] } },
  })),
});
