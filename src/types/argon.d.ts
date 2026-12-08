/**
 * Ce que le module emploie d'Argon (`enhancedcombathud` 4.1.2). Argon ne publie pas de types :
 * déclarations écrites d'après son code, à compléter à mesure des besoins.
 */

export interface ArgonComponent {
  readonly element: HTMLElement;
  readonly actor: Actor;
  /** Jeton affiché par le HUD ; absent sans canvas. */
  readonly token?: { id: string | null } | null;
  render(): Promise<HTMLElement>;
}

export type ArgonComponentClass<T extends ArgonComponent = ArgonComponent> = new () => T;

export type ArgonPortraitPanel = ArgonComponent;

export interface ArgonDrawerPanel extends ArgonComponent {
  /** Clé de traduction. */
  get title(): string;
  get categories(): object[];
}

export interface ArgonActionPanel extends ArgonComponent {
  /** Clé de traduction. */
  get label(): string;
  _getButtons(): Promise<ArgonComponent[]>;
  /** Les boutons du dernier rendu. */
  get buttons(): ArgonComponent[];
  get classes(): string[];
  /** Dessine les pastilles. */
  updateActionUse(): void;
  /** Masque le panneau sans bouton visible. */
  updateVisibility(): void;
}

export interface ArgonActionButton extends ArgonComponent {
  /** Clé de traduction. */
  get label(): string;
  get icon(): string;
  get visible(): boolean;
  /** 4 : fin de tour. */
  get colorScheme(): number;
  _onLeftClick(event?: MouseEvent): Promise<void>;
}

export interface ArgonWeaponSets extends ArgonComponent {
  _onSetChange(change: { sets: object; active: string }): Promise<void>;
}

export interface ArgonClasses {
  CORE: { CoreHud: ArgonCoreHud };
  PORTRAIT: { PortraitPanel: ArgonComponentClass<ArgonPortraitPanel> };
  DRAWER: { DrawerPanel: ArgonComponentClass<ArgonDrawerPanel> };
  MAIN: {
    ActionPanel: ArgonComponentClass<ArgonActionPanel>;
    BUTTONS: { ActionButton: ArgonComponentClass<ArgonActionButton> };
  };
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
