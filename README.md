# Encounter HUD – Cosmere RPG

Combat HUD for the [Cosmere RPG](https://github.com/the-metalworks/cosmere-rpg) system in Foundry VTT, built on
[Argon](https://github.com/theripper93/enhancedcombathud).

> [!WARNING]
> **AI notice:** this module is written by an AI (Claude), under human direction.
> For a HUD written by a human, see boxfriend's module:
> [enhancedcombathud-cosmere](https://github.com/boxfriend/enhancedcombathud-cosmere).

Work in progress: the HUD opens on characters and adversaries. Its portrait shows paths, health, focus,
investiture, conditions and injuries, opens the sheet and, for a character out of combat, takes short and long rests.
The turn panel picks fast or slow, starts the turn when the
earlier phases have acted, ends it (a boss plays its fast turn, then its slow one) and shows the actions and reaction
left. The skills drawer shows a grid of icons by
group (physical, cognitive, spiritual, then unlocked surges) with their modifiers: hover for the calculation, click to
roll. The other panels are still empty.

## Requirements

- Foundry VTT 13 (verified on 13.351)
- `cosmere-rpg` system 3.1.2 or later
- Modules: Argon (`enhancedcombathud`) and Cosmere Advanced Encounters (`cosmere-advanced-encounters`)
- Not compatible with `enhancedcombathud-cosmere-rpg`: disable it first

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

## License

[MIT](LICENSE)
