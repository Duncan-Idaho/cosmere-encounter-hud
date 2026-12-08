import type { Page } from '@playwright/test';
import { TEST_MODULE_ID } from './demo';

export interface QuenchReport {
    stats: { tests: number; passes: number; pending: number; failures: number };
    passes: { fullTitle: string }[];
    pending: { fullTitle: string }[];
    failures: { fullTitle: string; err?: { message?: string; stack?: string } }[];
}

/** Lance les lots du module de test dans la page et rend le rapport JSON de Quench. */
export async function runQuench(page: Page, filter = `${TEST_MODULE_ID}.**`): Promise<QuenchReport> {
    return page.evaluate(async (batches) => {
        const done = new Promise<string>((resolve) => {
            Hooks.once('quenchReports', ({ json }: { json: string }) => resolve(json));
        });
        // Le rapporteur de Quench écrit dans sa fenêtre : elle doit être ouverte avant le lancement.
        await quench.app.render({ force: true });
        await quench.runBatches(batches);
        return JSON.parse(await done);
    }, filter);
}

export function formatReport(who: string, report: QuenchReport): string {
    const lines = [
        ...report.passes.map((t) => `  ok    ${t.fullTitle}`),
        ...report.pending.map((t) => `  --    ${t.fullTitle}`),
        ...report.failures.map((t) => `  ÉCHEC ${t.fullTitle} : ${t.err?.message}`),
    ];
    const { passes, failures, pending } = report.stats;
    return [
        `Quench (${who}) : ${passes} réussi(s), ${failures} échec(s), ${pending} ignoré(s)`,
        ...lines,
    ].join('\n');
}
