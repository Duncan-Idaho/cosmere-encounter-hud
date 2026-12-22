// Le banc sur Foundry 14 : système 3.1.2 et Advanced Encounters 1.3.1 au manifeste ouvert (tests/e2e/instance.ts),
// dans sa propre instance (le service de bancs n'a pas de système Cosmere pour la V14).
// Argon 5.1.0 du manifeste, ou Argon 6 avec `E2E_ARGON=6`. Sans les modules de règles, qui déclarent
// `maximum: "13"`.
process.env.E2E_FOUNDRY = '14';

const { default: base } = await import('./playwright.config');

export default {
  ...base,
  globalSetup: './tests/e2e/global-setup.v14.ts',
  reporter: 'list',
  outputDir: `test-results/v14-argon${process.env.E2E_ARGON === '6' ? 6 : 5}`,
};
