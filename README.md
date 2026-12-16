# Daggerheart: Lancer Initiative

Replaces Daggerheart's spotlight tracker with popcorn-style initiative, like the LANCER system. It is based on [Lancer Initiative](https://codeberg.org/Bolts/lancer-initiative) by Bolts (Apache-2.0).

## Core Features

- **Activations:** Every combatant gets a number of activations each round. The default is 1, and you can change it with a formula in the module settings.
- **Popcorn turns:** Click an activation icon next to a combatant to start their turn, and click the X to end it. Players can start a turn when nobody else is acting, and the GM can start any turn.
- **Rounds:** The GM gets previous and next round buttons. Starting a new round refills everyone's activations, and the current round number is shown at the top of the tracker.
- **Solos:** Solo adversaries get 2 activations, or 3 if there are 5 or more characters in the combat.
- **Minion squads:** At the start of each round, living minions of the same type and side are split into squads the size of the party. Each squad takes one turn together and appears as a single row, such as "Zombie ×5". Every token in the squad gets the turn marker during its turn. A leader is picked first, and the squad is filled with the minions closest to that leader. Defeated minions drop out of their squad.
- **Tracker sorting:** The combatant currently acting moves to the top of its group, and combatants with no activations left move to the bottom. This can be turned off.
- **GM right-click menu:** Right-click a combatant in the tracker to add, remove, or undo an activation.
- **Spotlight compatibility:** Starting a turn still advances the system's spotlight countdowns, and the spotlight macro starts or ends a turn. Spotlight requests and action tokens are hidden.

## Optional Features

Each of these can be turned off in the module settings.

- **Minion Squad Rings:** Minions that have a token ring get a ring color for their squad.
- **Tinted Minion Squad Icons:** Minions without a token ring get their icon tinted with their squad's color.
- **Squad colors:** These apply to both options above. The colors are plain and get reused if there are more squads than colors. A token's original ring color and tint come back when its squad breaks up or combat ends.
- **Bonus Activations (Optional Rule):** The party has a shared pool of bonus activations, shown under Characters. Clicking one lets a character take an extra turn. Players choose one of their own characters, and the GM can choose anyone.
  - At the start of each round the party earns bonus activations if they are outnumbered. They get 1 when the opposition is double the party size, plus 1 for each additional party-size of opposition. With 5 characters, that is 1 bonus for 10 enemies, 2 for 15, and 3 for 20.
  - A squad of minions counts as one enemy, and defeated creatures are not counted.
  - The GM can add or remove bonus activations with the + and - buttons. That adjustment is added to the earned amount and carries over between rounds.

## Installation

1. In Foundry, go to Add-on Modules > Install Module.
2. Paste this into Manifest URL:
   ```
   https://github.com/MechanicalFerret/daggerheart-lancer-initiative/releases/latest/download/module.json
   ```
3. Enable Daggerheart: Lancer Initiative in your world.

Requires Foundry v14 and Daggerheart 2.13.0 or later. The GM needs to be logged in for squad colors and for players' bonus turns to work.

## License

Apache-2.0. See `LICENSE` and `NOTICE`.
