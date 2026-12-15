# Daggerheart: Lancer Initiative

Replaces Daggerheart's spotlight tracker with popcorn initiative, based on
[Lancer Initiative](https://codeberg.org/Bolts/lancer-initiative) by Bolts (Apache-2.0).

- Every combatant gets activations each round (default 1, set by a world formula). Solo adversaries get 2, or 3 with 5+ characters in the combat.
- Click an activation icon to start that combatant's turn; click the X to end it. Players can start a turn when nobody is acting.
- GM: "Next Round" refills everyone's activations. Right-click a combatant to add, remove or undo an activation.
- Starting a turn still progresses the system's spotlight countdowns.
- Daggerheart's spotlight requests and action-token display are hidden.

## Minion groups

At the start of each round, living minions of the same actor and side are split into squads the size of
the party (characters in the combat). Each squad is one row ("Zombie ×5") with one turn, and starting it
puts the turn marker on every token in the squad. 6 minions against 5 characters make a squad of 5 and a
single minion. Mark a minion defeated (skull on the row) to remove one from its squad; squads are
re-formed next round.

Each squad of 2+ living minions also gets a plain color (red, blue, green, ...; reused if there are more squads than colors).
Tokens with a ring get that ring color, tokens without get their icon tinted. Originals are restored when the squad breaks up or
combat ends. Both can be turned off in module settings.
