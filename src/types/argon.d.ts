/**
 * Ce que le module emploie d'Argon (`enhancedcombathud` 4.1.2). Argon ne publie pas de types :
 * déclarations écrites d'après son code, à compléter à mesure des besoins.
 */
import type { CosmereAction, HeldItem } from './cosmere';

export interface ArgonComponent {
  readonly element: HTMLElement;
  readonly actor: Actor;
  /** Jeton affiché par le HUD ; absent sans canvas. */
  readonly token?: { id: string | null } | null;
  render(): Promise<HTMLElement>;
}

export type ArgonComponentClass<T extends ArgonComponent = ArgonComponent> = new () => T;

export interface ArgonTooltipData {
  title: string;
  subtitle?: string;
  description?: string;
  /** `label` est traduit par Argon ; rien n'est échappé. */
  details?: { label: string; value: string }[];
  propertiesLabel?: string;
  properties?: { label: string }[];
}

export interface ArgonTooltip {
  render(): Promise<unknown>;
  _destroy(force?: boolean): void;
}

export interface ArgonItemButton extends ArgonComponent {
  get item(): CosmereAction;
  get quantity(): number | null;
  get hasTooltip(): boolean;
  get tooltipCls(): new (
    data: ArgonTooltipData,
    element: HTMLElement,
    orientation: string | null,
  ) => ArgonTooltip;
  get tooltipOrientation(): string | null;
  _tooltip: ArgonTooltip | null;
  getTooltipData(): Promise<ArgonTooltipData | null>;
  _onTooltipMouseEnter(event?: MouseEvent): Promise<void>;
  _onMouseLeave(event?: MouseEvent): Promise<void>;
  /** Ouvre le sélecteur de cibles quand `targets` en demande, puis passe l'évènement au clic. */
  _onPreLeftClick(event?: MouseEvent): Promise<void>;
  _onLeftClick(event?: MouseEvent): Promise<void>;
  _renderInner(): Promise<void>;
}

export interface ArgonButtonPanelButton extends ArgonComponent {
  /** Clé de traduction. */
  get label(): string;
  get icon(): string;
  get colorScheme(): number;
  _getPanel(): Promise<object>;
}

/** L'instance `ui.ARGON`. */
export interface ArgonHud {
  /** L'acteur affiché ; `null` quand le HUD est fermé. */
  _actor?: object | null;
  _tooltip?: ArgonTooltip | null;
  components?: {
    portrait?: { refresh(): void };
    main?: { constructor: { name: string }; buttons?: unknown[] }[];
  };
  /** Temporisé ; reconstruit tout le HUD. */
  refresh(): void;
  /** L'état des panneaux (ouvert ou non) de l'acteur affiché, par identifiant de panneau. */
  getState?(): Record<string, { visible: boolean; subPanels?: boolean[] }> | undefined;
  updateSidePortraitHuds(): void;
}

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
  /** Les effets temporaires de l'acteur, montrés sur le portrait. */
  getEffects(): Promise<unknown[]>;
  /** Boutons sous le portrait ; `label` est affiché tel quel. */
  _getButtons(): Promise<ArgonButton[]>;
  _renderInner(): Promise<void>;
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
  /** Dessine le gabarit, puis les boutons (sans attendre leur rendu). */
  _renderInner(): Promise<void>;
}

export interface ArgonActionButton extends ArgonComponent {
  /** Clé de traduction. */
  get label(): string;
  get icon(): string;
  get visible(): boolean;
  /** 4 : fin de tour. */
  get colorScheme(): number;
  _onLeftClick(event?: MouseEvent): Promise<void>;
  _renderInner(): Promise<void>;
}

export interface ArgonWeaponSet {
  primary: HeldItem | null;
  secondary: HeldItem | null;
}

export interface ArgonWeaponSets extends ArgonComponent {
  /** Les jeux, items résolus, et celui que l'acteur a retenu. */
  getSetData(): Promise<{ sets: Record<string, ArgonWeaponSet | undefined>; active: string }>;
  /** Les jeux vides par défaut (1 à 3). */
  getDefaultSets(): Promise<Record<string, { primary: null; secondary: null }>>;
  /** Le drapeau `weaponSets`, fusionné aux jeux par défaut, items résolus par `fromUuid`. */
  _getSets(): Promise<Record<string, ArgonWeaponSet>>;
  activateListeners(html: HTMLElement): Promise<void>;
  _onClick(event: Event): Promise<void>;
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
    BUTTONS: {
      ActionButton: ArgonComponentClass<ArgonActionButton>;
      ItemButton: new (options: {
        item: CosmereAction;
        inActionPanel?: boolean;
      }) => ArgonItemButton;
      ButtonPanelButton: ArgonComponentClass<ArgonButtonPanelButton>;
    };
    BUTTON_PANELS: {
      ButtonPanel: new (options: { id: string; buttons: ArgonComponent[] }) => object;
    };
  };
  PREFAB: { MacroPanel: ArgonComponentClass };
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
  defineMainPanels(panels: ArgonComponentClass[]): void;
  defineWeaponSets(weaponSets: ArgonComponentClass<ArgonWeaponSets>): void;
  /** `null` retire le suivi du déplacement. */
  defineMovementHud(movementHud: ArgonComponentClass | null): void;
  defineButtonHud(buttonHud: ArgonComponentClass<ArgonButtonHud>): void;
  defineSupportedActorTypes(types: string[]): void;
}
