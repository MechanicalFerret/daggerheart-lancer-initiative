# Daggerheart: Lancer Initiative

Replaces Daggerheart's spotlight tracker with popcorn initiative, based on
[Lancer Initiative](https://codeberg.org/Bolts/lancer-initiative) by Bolts (Apache-2.0). Licensed under Apache-2.0; see `LICENSE` and `NOTICE`.

## Features

- **Activations:** every combatant gets activations each round (default 1, set by a world formula that can use actor roll data).
- **Popcorn turns:** click an activation icon to start that combatant's turn, and the X to end it. Players can start a turn when nobody is acting. The GM can start any turn.
- **Rounds:** the GM gets previous/next round buttons. Next round refills everyone's activations. The tracker shows the current round at the top.
- **Solos:** solo adversaries get 2 activations, or 3 with 5+ characters in the combat.
- **Minion squads:** at the start of each round, living minions of the same actor and side are split into squads the size of the party. Each squad is one row ("Zombie ×5") with one turn, and starting it puts the turn marker on every token in the squad. Marking a minion defeated removes it from its squad.
- **Squad colors:** each squad of 2+ minions gets a plain color (reused if there are more squads than colors). Tokens with a ring get that ring color, tokens without get their icon tinted. Originals are restored when the squad breaks up or combat ends. Both can be turned off in module settings.
- **GM tools:** right-click a combatant to add, remove or undo an activation.
- **Sorting:** the acting combatant moves to the top of its group, and combatants with no activations left move to the bottom (a setting).
- **Spotlight compatibility:** starting a turn still progresses the system's spotlight countdowns, and the spotlight macro starts or ends the chosen combatant's turn. Spotlight requests and action tokens are hidden.

Known gap: effects with "act" duration don't expire on turn start, because the system doesn't expose that function.

## Installation

Requires Foundry VTT v14 and the Daggerheart system 2.13.0 or later.

1. Copy or symlink this folder into your Foundry `Data/modules/` directory, named exactly `daggerheart-lancer-initiative`.
2. Restart Foundry (or reload the setup screen).
3. Open your Daggerheart world, go to Settings → Manage Modules, enable **Daggerheart: Lancer Initiative**, and save.
4. Optional: adjust the activations formula, tracker sorting and squad color options under Settings → Configure Settings → Module Settings.

The GM must be logged in for squad colors to apply.
