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

export interface ArgonButton {
  id?: string;
  icon: string;
  label: string;
  onClick(): void;
}

export interface ArgonPortraitPanel extends ArgonComponent {
  get template(): string;
  get effectClass(): ArgonComponentClass<ArgonEffect>;
  getData(): Promise<object>;
  /** Boutons sous le portrait ; `label` est affiché tel quel. */
  _getButtons(): Promise<ArgonButton[]>;
}

export interface ArgonEffect extends ArgonComponent {
  _onLeftClick(): Promise<void>;
}

/** Colonne de boutons à côté du portrait. */
export interface ArgonButtonHud extends ArgonComponent {
  get visible(): boolean;
  /** `label` est une clé de traduction. */
  _getButtons(): Promise<ArgonButton[]>;
}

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

export interface ArgonMovementHud extends ArgonComponent {
  get visible(): boolean;
  get classes(): string[];
  _renderInner(): Promise<void>;
  /** Appelé à la fin de chaque rendu. */
  updateMovement(): void;
  onTokenUpdate(updates: object): void;
}

export interface ArgonClasses {
  CORE: { CoreHud: ArgonCoreHud };
  PORTRAIT: {
    PortraitPanel: ArgonComponentClass<ArgonPortraitPanel>;
    Effect: ArgonComponentClass<ArgonEffect>;
  };
  DRAWER: {
    DrawerPanel: ArgonComponentClass<ArgonDrawerPanel>;
    DrawerButton: new (cells: ArgonDrawerCell[]) => ArgonDrawerButton;
  };
  MAIN: {
    ActionPanel: ArgonComponentClass<ArgonActionPanel>;
    BUTTONS: { ActionButton: ArgonComponentClass<ArgonActionButton> };
  };
  WeaponSets: ArgonComponentClass<ArgonWeaponSets>;
  MovementHud: ArgonComponentClass<ArgonMovementHud>;
  ButtonHud: ArgonComponentClass<ArgonButtonHud>;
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
  defineButtonHud(buttonHud: ArgonComponentClass<ArgonButtonHud>): void;
  defineSupportedActorTypes(types: string[]): void;
}
