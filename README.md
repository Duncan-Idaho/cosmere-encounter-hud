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
left.

The actor's own actions are sorted by cost (1, 2, 3 actions, free, reaction, special); empty panels are hidden, and a
click uses the action through the system, so Advanced Encounters counts it. Argon's macro panel is there too. The
"Action pack" button adds the system's Basic or Common Actions Pack to the displayed actor, or to all selected tokens:
always for the GM, and for players on their own actors unless the world setting forbids it. The skills drawer is still
empty.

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
