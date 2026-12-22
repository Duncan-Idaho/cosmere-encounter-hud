# Encounter HUD – Cosmere RPG

Combat HUD for the [Cosmere RPG](https://github.com/the-metalworks/cosmere-rpg) system in Foundry VTT, built on
[Argon](https://github.com/theripper93/enhancedcombathud).

> [!WARNING]
> **AI notice:** this module is written by an AI (Claude), under human direction. A personal module, shared publicly in case it helps someone else. It is written with AI assistance and developed separately: it is not affiliated with The Metalworks or with any community module, and it does not aim to replace any of them. No contributions or requests are sent to those projects.
> For a HUD written by a human, see boxfriend's module:
> [enhancedcombathud-cosmere](https://github.com/boxfriend/enhancedcombathud-cosmere).

Work in progress: the HUD opens on characters and adversaries. Its portrait shows paths, health, focus,
investiture, conditions and injuries, opens the sheet and, for a character out of combat, takes short and long rests.
The turn panel, first in the bar, picks fast or slow, starts the turn when the
earlier phases have acted and ends it (a boss plays its fast turn, then its slow one). With a token, the actions and
reaction left are shown at the top of the movement column. A greyed-out button, including a fast turn barred by
Surprised or Unconscious, only answers to whom the “Who can use a greyed-out button” setting allows (Advanced
Encounters set to block refuses what a condition forbids to everyone). A button is active only if one group of
actions, ordinary or reserved by another module, can pay its whole cost. With the Advanced Encounters fork (1.3.1.19 or
later), the actions an Unconscious character cannot use are greyed out too (the sheet stays free unless Advanced
Encounters blocks), a Prone one gets a “Stand up” button among the free actions, with the effect of the combat
tracker's icon, the movement grid counts Slowed, Prone and standing up before any Move action, and reserved actions
(Flamestance, Windstance) add no movement.

The actor's own actions are direct buttons, one panel per cost (1, 2, 3 actions, free, reaction, special), titled with
the cost's glyph; empty panels are hidden, and a click uses the action through the system, so Advanced Encounters counts
it. The bar stops before the chat input or the sidebar: the columns are shared between the panels, and what does not fit
opens from a **+N** button (on a small screen with a large manual HUD scale, the bar can still be too wide). Argon's
macro panel is there too.

A small button next to the sheet button adds a Basic or Common Actions Pack to the displayed actor, or to all selected
tokens: always for the GM, and for players on their own actors unless the world setting forbids it. It is hidden once the
displayed actor has a pack (its actions, or a pack left among its items). When the Stormlight or Mistborn Handbook module
is active, it offers that Handbook's packs instead of the system's. The Stormlight Handbook and the system do not give
their unarmed attack the same identifier, so an actor equipped from one and then given the other's pack (by dropping it
on the sheet, or with the button on a multiple selection) gets two: delete one on the sheet.

On the actor of an unlinked token (the default for imported adversaries), the Cosmere system (3.1.2) leaves an action
pack closed. While this module is active it completes it, whether the pack was dropped on the sheet or added with the
button: the actions are granted and the pack removed. A pack already stuck there stays: delete it and add it again.

Actions of an item that must be equipped and is not are hidden, as on the sheet.

The strikes panel shows the weapons equipped on the sheet, plus the unarmed attack: a click uses the weapon's strike
(action cost, test, damage, ammunition). Argon's three weapon sets are shortcuts: choosing one changes the equipment on
the sheet and puts away the weapons it does not contain. A set the hands cannot hold is refused with a message, and
other held objects are never removed.

**Reactive Strike.** Out of your turn, with a reaction left and the *Reactive Strike* action, a weapon button is not greyed
out: it is framed and shows the reaction and focus it will spend. Clicking it uses *Reactive Strike*, then the weapon's
strike; if the focus is missing or the system's window is closed, no strike follows. A *Reactive Strike* used elsewhere
(the sheet, another module's button) or whose strike was abandoned leaves that strike due: the button shows a check mark
and costs nothing more. Whether an enemy has left your reach is your call, as on the sheet. The *Reactive Strike* and
*Strike* buttons ask which weapon or unarmed attack to use (no question when there is only one), then roll its strike.
*Reactive Strike* is a melee attack: ranged weapons are not offered and stay greyed out off turn. A thrown weapon (axe,
knife) is offered to strike with: its tooltip and the target picker's rings then give its reach, not its thrown range. An adversary can also use
its attacks that cost 1 action and have a reach, from their own buttons or the choice; since the system only gives reach
and range in the description, an attack that states neither is offered. With nothing to strike with, the button says so
and spends nothing. With the Cosmere Advanced Encounters fork 1.3.1.18 or later, the strike that follows costs no
action, except an adversary's attack that is not one of its *Strike* actions (the fork does not recognize it).

The skills drawer shows a grid of icons by group (physical, cognitive, spiritual, then unlocked surges) with their
modifiers: hover for the calculation, click to roll. Below the skills, a **Plot die** button rolls `1dp` on its own, without a modifier or an action cost, in the current roll mode.

A long tooltip can be entered with the mouse and scrolled; it closes when the mouse leaves it or at the next click.

## Requirements

- Foundry VTT 13 (verified on 13.351)
- `cosmere-rpg` system 3.1.2 or later
- Modules: Argon (`enhancedcombathud`) and Cosmere Advanced Encounters (`cosmere-advanced-encounters`)
- Conditions (forbidden actions greyed out, “Stand up”, speed after Slowed, Prone or standing up) need the
  [Cosmere Advanced Encounters fork](https://github.com/Duncan-Idaho/cosmere-advanced-encounters) 1.3.1.19 or later.
  With the original module or an older fork, these are simply absent: nothing is greyed out by a condition, there is no
  “Stand up” button, and the grid shows the speed on the sheet
- With Advanced Cards 0.5.6 or later, a Prone character has its own “Stand Up” action: the HUD shows it instead of its
  “Stand up” button
- Not compatible with `enhancedcombathud-cosmere-rpg`: disable it first

## Installation

In Foundry's setup screen, **Add-on Modules → Install Module**, paste a manifest URL:

- latest release (the usual choice; Foundry also finds updates there):
  `https://github.com/Duncan-Idaho/cosmere-encounter-hud/releases/latest/download/module.json`
- a given release, to install that exact version:
  `https://github.com/Duncan-Idaho/cosmere-encounter-hud/releases/download/<tag>/module.json`

## Development

```
npm ci
npm run build      # the module, in dist/
npm run typecheck
npm run lint
npm test
```

Link `dist/` as the module folder of a test instance. The build is not minified: Argon derives templates and hooks
from class names.

## Releasing

The tag is the version (`v1.2.3`): `version` stays `0.0.0` in the repository. Publishing a GitHub release runs
`.github/workflows/release.yml`, which builds and checks the tagged commit, then attaches `module.json` and
`module.zip` to the release. In that `module.json`, `manifest` points to the latest release (where Foundry
looks for updates) and `download` to the zip of this very release.

1. Check that `main` is green and pick a tag never used before.
2. Publish the release (it becomes "latest", so Foundry offers it as an update):
   ```
   gh release create v0.0.1 --target main --title v0.0.1 --generate-notes
   ```
3. Wait for the `Release` run (`gh run watch`): the release can only be installed once its two files are attached.
   If the run fails, fix `main` and publish a new tag.
4. On a Windows machine set up for the Foundry test benches (see `CLAUDE.md`), check that a fresh instance installs
   it by the `latest` manifest URL and opens the HUD (PowerShell):
   ```
   $env:MANIFEST_URL = 'https://github.com/Duncan-Idaho/cosmere-encounter-hud/releases/latest/download/module.json'
   npm run test:release
   ```

## Icons

Skill icons in `assets/icons/` come from [game-icons.net](https://game-icons.net), licensed
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) (recolored white, otherwise unmodified):

- "Feather" by Lorc: <https://game-icons.net/1x1/lorc/feather.html>
- "Strong" by Lorc: <https://game-icons.net/1x1/lorc/strong.html>
- "Hammer Drop" by Lorc: <https://game-icons.net/1x1/lorc/hammer-drop.html>
- "Stiletto" by Lorc: <https://game-icons.net/1x1/lorc/stiletto.html>
- "Hidden" by Lorc: <https://game-icons.net/1x1/lorc/hidden.html>
- "Hood" by Lorc: <https://game-icons.net/1x1/lorc/hood.html>
- "Anvil Impact" by Lorc: <https://game-icons.net/1x1/lorc/anvil-impact.html>
- "Brain" by Lorc: <https://game-icons.net/1x1/lorc/brain.html>
- "Meditation" by Lorc: <https://game-icons.net/1x1/lorc/meditation.html>
- "Screaming" by Lorc: <https://game-icons.net/1x1/lorc/screaming.html>
- "Open Book" by Lorc: <https://game-icons.net/1x1/lorc/open-book.html>
- "Caduceus" by Delapouite: <https://game-icons.net/1x1/delapouite/caduceus.html>
- "Drama Masks" by Lorc: <https://game-icons.net/1x1/lorc/drama-masks.html>
- "Campfire" by Lorc: <https://game-icons.net/1x1/lorc/campfire.html>
- "Light Bulb" by Lorc: <https://game-icons.net/1x1/lorc/light-bulb.html>
- "Flying Flag" by Lorc: <https://game-icons.net/1x1/lorc/flying-flag.html>

Perception and Persuasion use Font Awesome icons (shipped with Foundry).

The action glyphs are drawn for this module.

The contact sheet in `docs/` also shows Font Awesome Free SVGs ([CC BY 4.0](https://fontawesome.com/license/free)).

## License

[MIT](LICENSE)
