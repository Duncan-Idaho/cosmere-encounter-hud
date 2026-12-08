import type { Page } from '@playwright/test';
import { ADVERSARIES } from './demo';

/** Les adversaires importés dans le monde, retrouvés comme le script les a choisis. */
export function findAdversaries(
  page: Page,
): Promise<Record<string, { name: string; role: string }>> {
  return page.evaluate(
    (wanted) =>
      Object.fromEntries(
        wanted.map(({ key, pattern, role }: { key: string; pattern?: string; role?: string }) => {
          const actor = game.actors.find(
            (a: any) =>
              a.type === 'adversary' &&
              (pattern ? new RegExp(pattern, 'i').test(a.name) : a.system.role === role),
          );
          return [key, { name: actor?.name, role: actor?.system.role }];
        }),
      ),
    [...ADVERSARIES] as { key: string; pattern?: string; role?: string }[],
  );
}
