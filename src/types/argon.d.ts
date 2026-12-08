/**
 * Ce que le module emploie d'Argon (`enhancedcombathud` 4.1.2). Argon ne publie pas de types :
 * déclarations écrites d'après son code, à compléter à mesure des besoins.
 */

import type { CosmereItem } from './cosmere';

export interface ArgonComponent {
  readonly element: HTMLElement;
  readonly actor: Actor;
  render(): Promise<HTMLElement>;
}

export type ArgonComponentClass<T extends ArgonComponent = ArgonComponent> = new () => T;

export type ArgonPortraitPanel = ArgonComponent;

export interface ArgonTooltipData {
  title: string;
  subtitle: string;
  description: string;
  /** `label` : clé de traduction. */
  details: { label: string; value: string }[];
  propertiesLabel: string;
  properties: { label: string }[];
}

export interface ArgonItemButton extends ArgonComponent {
  readonly item: unknown;
  readonly quantity: number | null;
  readonly hasTooltip: boolean;
  _tooltip: { _destroy(force?: boolean): void } | null;
  getTooltipData(): Promise<ArgonTooltipData | null>;
  _renderInner(): Promise<void>;
  _onLeftClick(event?: Event): Promise<void>;
}

export type ArgonItemButtonClass = new (options: {
  item: object;
  inActionPanel?: boolean;
}) => ArgonItemButton;

export interface ArgonDrawerPanel extends ArgonComponent {
  /** Clé de traduction. */
  get title(): string;
  get categories(): object[];
}

export interface ArgonActionPanel extends ArgonComponent {
  /** Clé de traduction. */
  get label(): string;
  _getButtons(): Promise<ArgonComponent[]>;
}

export interface ArgonWeaponSet {
  primary: CosmereItem | null;
  secondary: CosmereItem | null;
}

export interface ArgonWeaponSets extends ArgonComponent {
  /** Les jeux, items résolus, et celui que l'acteur a retenu. */
  getSetData(): Promise<{ sets: Record<string, ArgonWeaponSet | undefined>; active: string }>;
  activateListeners(html: HTMLElement): Promise<void>;
  _onClick(event: Event): Promise<void>;
  _onSetChange(change: { sets: object; active: string }): Promise<void>;
}

export interface ArgonClasses {
  CORE: { CoreHud: ArgonCoreHud };
  PORTRAIT: { PortraitPanel: ArgonComponentClass<ArgonPortraitPanel> };
  DRAWER: { DrawerPanel: ArgonComponentClass<ArgonDrawerPanel> };
  MAIN: {
    ActionPanel: ArgonComponentClass<ArgonActionPanel>;
    BUTTONS: { ItemButton: ArgonItemButtonClass };
  };
  WeaponSets: ArgonComponentClass<ArgonWeaponSets>;
}

/** Le HUD construit par Argon à `ready` (`ui.ARGON`), pour ce que le module en lit. */
export interface ArgonHud {
  /** L'acteur affiché. */
  _actor: Actor | null;
  refresh(): void;
}

/** La classe `CoreHud`, argument du hook `argonInit`. */
export interface ArgonCoreHud {
  /** Méthode interne : affiche une erreur permanente sans module `enhancedcombathud-<système>`. */
  prototype: { performModuleCheck?: () => void };
  ARGON: ArgonClasses;
  definePortraitPanel(panel: ArgonComponentClass<ArgonPortraitPanel>): void;
  defineDrawerPanel(panel: ArgonComponentClass<ArgonDrawerPanel>): void;
  /** Ajoute à la liste, dans l'ordre d'affichage. */
  defineMainPanels(panels: ArgonComponentClass<ArgonActionPanel>[]): void;
  defineWeaponSets(weaponSets: ArgonComponentClass<ArgonWeaponSets>): void;
  /** `null` retire le suivi du déplacement. */
  defineMovementHud(movementHud: ArgonComponentClass | null): void;
  defineSupportedActorTypes(types: string[]): void;
}
