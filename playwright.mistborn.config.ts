// Bancs sur le monde réaliste de Mistborn (voir CLAUDE.md).
import { defineConfig } from '@playwright/test';
import stormlight from './playwright.stormlight.config';

// Lue par global-setup et par les essais, importés après cette configuration.
process.env.DEMO_UNIVERSE = 'mistborn';

export default defineConfig(stormlight);
