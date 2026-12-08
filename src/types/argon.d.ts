/**
 * Ce que le module emploie d'Argon (`enhancedcombathud` 4.1.2). Argon ne publie pas de types :
 * déclarations écrites d'après son code, à compléter à mesure des besoins.
 */
import type { CosmereAction, CosmereActor } from './cosmere';

export interface ArgonTooltipData {
  title: string;
  subtitle?: string;
  description?: string;
  /** `label` est traduit par Argon ; rien n'est échappé. */
  details?: { label: string; value: string }[];
}

export interface ArgonTooltip {
  render(): Promise<unknown>;
  _destroy(force?: boolean): void;
}

export declare class ArgonComponent {
  readonly element: HTMLElement;
  readonly actor: CosmereActor;
  /** Clé de traduction. */
  get label(): string;
  get icon(): string;
  get colorScheme(): number | null;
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
  render(): Promise<HTMLElement>;
}

export type ArgonComponentClass = new () => object;

export declare class ArgonDrawerPanel extends ArgonComponent {
  /** Clé de traduction. */
  get title(): string;
  get categories(): object[];
}

export declare class ArgonActionPanel extends ArgonComponent {
  _getButtons(): Promise<ArgonComponent[]>;
}

export declare class ArgonWeaponSets extends ArgonComponent {
  _onSetChange(change: { sets: object; active: string }): Promise<void>;
}

export declare class ArgonActionButton extends ArgonComponent {
  _onLeftClick(event?: MouseEvent): Promise<void>;
}

export declare class ArgonItemButton extends ArgonActionButton {
  constructor(options: { item: CosmereAction });
  get item(): CosmereAction;
  get quantity(): number | null;
  _onMouseLeave(event?: MouseEvent): Promise<void>;
}

export declare class ArgonButtonPanelButton extends ArgonComponent {
  _getPanel(): Promise<object>;
}

export interface ArgonClasses {
  CORE: { CoreHud: ArgonCoreHud };
  PORTRAIT: { PortraitPanel: ArgonComponentClass };
  DRAWER: { DrawerPanel: typeof ArgonDrawerPanel };
  MAIN: {
    ActionPanel: typeof ArgonActionPanel;
    BUTTONS: {
      ActionButton: typeof ArgonActionButton;
      ItemButton: typeof ArgonItemButton;
      ButtonPanelButton: typeof ArgonButtonPanelButton;
    };
    BUTTON_PANELS: {
      ButtonPanel: new (options: { id: string; buttons: ArgonComponent[] }) => object;
    };
  };
  PREFAB: { MacroPanel: ArgonComponentClass };
  WeaponSets: typeof ArgonWeaponSets;
}

/** La classe `CoreHud`, argument du hook `argonInit`. */
export interface ArgonCoreHud {
  /** Méthode interne : affiche une erreur permanente sans module `enhancedcombathud-<système>`. */
  prototype: { performModuleCheck?: () => void };
  ARGON: ArgonClasses;
  definePortraitPanel(panel: ArgonComponentClass): void;
  defineDrawerPanel(panel: ArgonComponentClass): void;
  /** Ajoute à la liste, dans l'ordre d'affichage. */
  defineMainPanels(panels: ArgonComponentClass[]): void;
  defineWeaponSets(weaponSets: ArgonComponentClass): void;
  /** `null` retire le suivi du déplacement. */
  defineMovementHud(movementHud: ArgonComponentClass | null): void;
  defineSupportedActorTypes(types: string[]): void;
}

/** L'instance `ui.ARGON`. */
export interface ArgonHud {
  /** L'acteur affiché ; `null` quand le HUD est fermé. */
  _actor: CosmereActor | null;
  /** Temporisé. */
  refresh(): void;
  _tooltip: ArgonTooltip | null;
}
