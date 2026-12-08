/**
 * Ce que le module emploie d'Argon (`enhancedcombathud` 4.1.2). Argon ne publie pas de types :
 * déclarations écrites d'après son code, à compléter à mesure des besoins.
 */

export interface ArgonComponent {
  readonly element: HTMLElement;
  readonly actor: Actor;
  render(): Promise<HTMLElement>;
}

export type ArgonComponentClass<T extends ArgonComponent = ArgonComponent> = new () => T;

export type ArgonPortraitPanel = ArgonComponent;

export interface ArgonDrawerPanel extends ArgonComponent {
  /** Clé de traduction. */
  get title(): string;
  get classes(): string[];
  get categories(): object[];
  /** Méthode interne : ouvre ou ferme l'onglet, et fixe sa hauteur maximale. */
  _expandPanel(index: number | string | null): void;
}

export interface ArgonDrawerCell {
  /** HTML. */
  label: string;
  onClick?: (event: Event) => void;
}

/** Une ligne du tiroir. */
export interface ArgonDrawerButton extends ArgonComponent {
  get interceptDialogs(): boolean;
}

export interface ArgonActionPanel extends ArgonComponent {
  /** Clé de traduction. */
  get label(): string;
  _getButtons(): Promise<ArgonComponent[]>;
}

export interface ArgonWeaponSets extends ArgonComponent {
  _onSetChange(change: { sets: object; active: string }): Promise<void>;
}

export interface ArgonClasses {
  CORE: { CoreHud: ArgonCoreHud };
  PORTRAIT: { PortraitPanel: ArgonComponentClass<ArgonPortraitPanel> };
  DRAWER: {
    DrawerPanel: ArgonComponentClass<ArgonDrawerPanel>;
    DrawerButton: new (cells: ArgonDrawerCell[]) => ArgonDrawerButton;
  };
  MAIN: { ActionPanel: ArgonComponentClass<ArgonActionPanel> };
  WeaponSets: ArgonComponentClass<ArgonWeaponSets>;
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
