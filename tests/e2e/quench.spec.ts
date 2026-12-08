import { writeFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { formatReport, runQuench } from './quench';

for (const who of ['gm', 'player'] as const) {
  test(`tests Quench (${who === 'gm' ? 'MJ' : 'joueur'})`, async ({ gm, player }, testInfo) => {
    const report = await runQuench(who === 'gm' ? gm : player);
    console.log(formatReport(who, report));
    // Rapport complet gardé sous test-results/, réussite comprise.
    const file = testInfo.outputPath(`quench-${who}.json`);
    await writeFile(file, JSON.stringify(report, null, 2));
    await testInfo.attach(`quench-${who}.json`, { path: file, contentType: 'application/json' });

    expect(report.stats.tests, 'aucun test Quench exécuté').toBeGreaterThan(0);
    expect(report.failures.map((f) => `${f.fullTitle} : ${f.err?.message}`)).toEqual([]);
  });
}
