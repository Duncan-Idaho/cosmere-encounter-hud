// Le style « compact » d'Argon 6 (`hudStyle: "fantasy"`) range lui-même la barre, à la place du rangement en
// colonnes du HUD : nos panneaux s'y réduisent à des cases « +N » et se chevauchent. Décision de l'humain (#101) :
// le HUD ne le prend pas en charge. Le MJ garde le style classique ; Argon 4 et 5 n'ont pas ce réglage.
import { MODULE_ID } from '../constants';

const ARGON = 'enhancedcombathud';
const STYLE = `${ARGON}.hudStyle`;
const ONBOARDING = `${ARGON}.styleOnboarding`;
/** Classe du dialogue d'Argon 6 qui propose au MJ, une fois, de passer au style compact. */
const ONBOARDING_CLASS = 'ech-onboarding';

export interface StyleSettings {
  has(key: string): boolean;
  get(key: string): unknown;
  set(key: string, value: unknown): Promise<unknown>;
}

/** Vrai quand Argon a le réglage de style et qu'il vaut le style compact. */
export function isCompact(settings: StyleSettings): boolean {
  return settings.has(STYLE) && settings.get(STYLE) === 'fantasy';
}

/**
 * Remet le style classique (MJ seulement : réglage du monde) et marque le dialogue d'accueil comme vu.
 * Vrai quand le style a été changé, pour prévenir le MJ.
 */
export async function keepClassic(settings: StyleSettings, isGM: boolean): Promise<boolean> {
  if (!isGM) return false;
  if (settings.has(ONBOARDING) && !settings.get(ONBOARDING)) await settings.set(ONBOARDING, true);
  if (!isCompact(settings)) return false;
  await settings.set(STYLE, 'classic');
  return true;
}

/** Le dialogue d'accueil d'Argon 6, reconnu à sa classe. */
export function isOnboardingDialog(app: { options?: { classes?: string[] } }): boolean {
  return !!app.options?.classes?.includes(ONBOARDING_CLASS);
}

const settingsApi = (): StyleSettings => ({
  has: (key) => game.settings!.settings.has(key as never),
  get: (key) => {
    const [namespace, name] = key.split(/\.(.*)/s) as [string, string];
    return (game.settings as unknown as { get(n: string, k: string): unknown }).get(
      namespace,
      name,
    );
  },
  set: (key, value) => {
    const [namespace, name] = key.split(/\.(.*)/s) as [string, string];
    return (
      game.settings as unknown as { set(n: string, k: string, v: unknown): Promise<unknown> }
    ).set(namespace, name, value);
  },
});

const warn = () =>
  (
    ui as unknown as { notifications: { info(message: string, options: object): void } }
  ).notifications.info(`${MODULE_ID}.warning.compactStyle`, { localize: true });

async function enforce(): Promise<void> {
  if (await keepClassic(settingsApi(), !!game.user?.isGM)) warn();
}

/** À `argonInit` : Argon 6 enregistre ses réglages juste avant et ouvre son dialogue d'accueil juste après. */
export function refuseCompactStyle(): void {
  void enforce();
  // Le dialogue s'ouvre avant que le réglage « déjà vu » soit écrit : le fermer, sans choix.
  Hooks.on('renderDialogV2', (app: { options?: { classes?: string[] }; close(): unknown }) => {
    if (isOnboardingDialog(app)) void app.close();
  });
  // Choisi plus tard dans les réglages du monde.
  // Un premier choix crée le réglage du monde, les suivants le modifient.
  for (const hook of ['createSetting', 'updateSetting'] as const) {
    Hooks.on(hook, (setting: { key?: string }) => {
      if (setting.key === STYLE) void enforce();
    });
  }
}
