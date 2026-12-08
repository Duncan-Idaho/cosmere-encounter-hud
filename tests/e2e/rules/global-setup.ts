// Instance neuve avec le HUD et les modules de règles du poste.
import { chromium } from '@playwright/test';
import { DEMO, MODULES, TEST_MODULE_ID } from '../demo';
import { join, leave } from '../foundry';
import { INSTANCE_NAME, startInstance } from '../instance';
import { enableModules } from '../seed';
import { HANDBOOK_ID, rulesModulesAvailable, stageRulesModules, WORLDGUIDE_ID } from './modules';

export default async function globalSetup(): Promise<() => void> {
  if (!rulesModulesAvailable()) throw new Error('modules de règles absents : COSMERE_MODULES_DIR');
  const instance = startInstance(['dist', ...stageRulesModules(INSTANCE_NAME)]);
  const stop = () => {
    if (process.env.E2E_KEEP) console.log(`Instance laissée en marche : ${instance.url}`);
    else instance.stop();
  };
  try {
    process.env.E2E_BASE_URL = instance.url;
    const browser = await chromium.launch();
    try {
      const gm = await join(browser, instance.url, DEMO.gm);
      const own = MODULES.filter((id) => id !== 'quench' && id !== TEST_MODULE_ID);
      await enableModules(gm.page, [...own, HANDBOOK_ID, WORLDGUIDE_ID]);
      await leave(gm);
    } finally {
      await browser.close();
    }
  } catch (error) {
    instance.stop();
    throw error;
  }
  return stop;
}
