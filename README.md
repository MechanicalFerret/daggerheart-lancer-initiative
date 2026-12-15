# Daggerheart: Lancer Initiative

Replaces Daggerheart's spotlight tracker with popcorn initiative, based on
[Lancer Initiative](https://codeberg.org/Bolts/lancer-initiative) by Bolts (Apache-2.0).

- Every combatant gets activations each round (default 1, set by a world formula). Solo adversaries get 2, or 3 with 5+ characters in the combat.
- Click an activation icon to start that combatant's turn; click the X to end it. Players can start a turn when nobody is acting.
- GM: "Next Round" refills everyone's activations. Right-click a combatant to add, remove or undo an activation.
- Starting a turn still progresses the system's spotlight countdowns.
- Daggerheart's spotlight requests and action-token display are hidden.

## Minion groups

Living minions of the same actor and side collapse into one row ("Zombie ×6"). The group gets
`ceil(minions / characters in combat)` turns per round. Starting a turn spends one and highlights every
minion token in the group with the turn marker. Mark a minion defeated (skull on the row) to remove one from the group.
