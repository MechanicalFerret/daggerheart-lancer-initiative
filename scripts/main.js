const MODULE_ID = "daggerheart-lancer-initiative";
const TEMPLATES = `modules/${MODULE_ID}/templates`;

/* -------------------------------------------- */
/*  Activation helpers                          */
/* -------------------------------------------- */

const isMinion = combatant => combatant.actor?.system?.type === "minion";

const baseKey = combatant => `${combatant.actorId}|${sideOf(combatant)}|${combatant.hidden}`;

/**
 * Split living minions of each actor/side into squads the size of the party. The first member of
 * each squad holds its one turn. Defeated minions get no squad (-1) and no turn.
 * @returns {Map<string, {squad: number, value: number}>} by combatant id
 */
const planSquads = combat => {
  const party = Math.max(1, combat.combatants.filter(c => !c.isNPC).length);
  const byBase = new Map();
  const plan = new Map();
  for (const c of combat.combatants) {
    if (!isMinion(c)) continue;
    if (c.isDefeated) plan.set(c.id, { squad: -1, value: 0 });
    else byBase.set(baseKey(c), [...(byBase.get(baseKey(c)) ?? []), c]);
  }
  for (const members of byBase.values()) {
    members.sort((a, b) => a.id.localeCompare(b.id));
    members.forEach((c, i) => plan.set(c.id, { squad: Math.floor(i / party), value: i % party === 0 ? 1 : 0 }));
  }
  return plan;
};

const squadOf = combatant =>
  combatant.getFlag(MODULE_ID, "squad") ?? planSquads(combatant.parent).get(combatant.id)?.squad ?? 0;

/** Minions in the same squad (same actor, side and visibility) share one turn. */
const groupKey = combatant => (isMinion(combatant) ? `${baseKey(combatant)}|${squadOf(combatant)}` : null);

const groupMembers = combatant => {
  const key = groupKey(combatant);
  return key ? (combatant.parent?.combatants.filter(m => groupKey(m) === key) ?? []) : [];
};

const aliveMembers = combatant => groupMembers(combatant).filter(m => !m.isDefeated);

/** Alive members (at least 2) acting as one group, or null for a lone combatant. */
const groupOf = combatant => {
  const alive = aliveMembers(combatant);
  return alive.length >= 2 ? alive : null;
};

const groupPool = combatant => groupMembers(combatant).reduce((sum, m) => sum + getValue(m), 0);

const minionMax = combatant => planSquads(combatant.parent).get(combatant.id)?.value ?? 0;

const defaultMax = combatant => {
  if (isMinion(combatant)) return minionMax(combatant);
  if (combatant.actor?.system?.type === "solo") {
    const characters = combatant.parent?.combatants.filter(c => !c.isNPC).length ?? 0;
    return characters >= 5 ? 3 : 2;
  }
  const formula = game.settings.get(MODULE_ID, "activationsFormula") || "1";
  try {
    const data = combatant.actor?.getRollData() ?? {};
    return Math.max(0, Math.round(new Roll(formula, data).evaluateSync({ strict: false }).total));
  } catch {
    return 1;
  }
};

const getMax = combatant => combatant.getFlag(MODULE_ID, "activations.max") ?? defaultMax(combatant);

const getValue = combatant =>
  combatant.getFlag(MODULE_ID, "activations.value") ??
  (combatant.parent?.round > 0 ? getMax(combatant) : 0);

const addValue = (combatant, n) => combatant.setFlag(MODULE_ID, "activations.value", getValue(combatant) + n);

const addMax = (combatant, n) => {
  const max = getMax(combatant);
  const value = getValue(combatant);
  return combatant.setFlag(MODULE_ID, "activations", {
    value: Math.clamp(value + n, 0, Math.max(0, max + n)),
    max: Math.max(0, max + n)
  });
};

const sideOf = combatant => {
  const disposition =
    combatant.token?.disposition ?? combatant.actor?.prototypeToken.disposition ?? CONST.TOKEN_DISPOSITIONS.HOSTILE;
  if (!combatant.isNPC) return "player";
  return { [-2]: "secret", [-1]: "enemy", 0: "neutral", 1: "friendly" }[disposition] ?? "enemy";
};

const resetActivations = (combat, round) => {
  const plan = planSquads(combat);
  return combat.update({
    combatants: combat.combatants.map(c => {
      const squad = plan.get(c.id);
      const skip = combat.settings.skipDefeated && c.isDefeated;
      const max = squad ? squad.value : getMax(c);
      return {
        _id: c._id,
        [`flags.${MODULE_ID}.activations.value`]: round > 0 && !skip ? max : 0,
        ...(squad && { [`flags.${MODULE_ID}.squad`]: squad.squad })
      };
    })
  });
};

/* -------------------------------------------- */
/*  Turn control                                */
/* -------------------------------------------- */

async function activateCombatant(combat, id) {
  let leader = combat.combatants.get(id);
  if (!leader) return combat;

  // A group of minions spends one activation from whichever member holds one
  const group = groupOf(leader);
  const candidates = group ? groupMembers(leader) : [leader];
  const holders = candidates.filter(m => getValue(m) > 0);
  if (!holders.length) return combat;
  const holder = holders.find(m => !m.isDefeated) ?? holders[0];
  if (group && leader.isDefeated) leader = group[0];

  const mayAct = game.user.isGM || (combat.turn == null && leader.isOwner);
  if (!mayAct) {
    ui.notifications.warn("DHLANCERINIT.WaitForTurn", { localize: true });
    return combat;
  }

  // Keep the system's per-spotlight countdown progression
  try {
    const { updateCountdowns } = game.system.api.applications.ui.DhCountdowns;
    const { spotlight, characterSpotlight } = CONFIG.DH.GENERAL.countdownProgressionTypes;
    if (leader.actor?.type === "character") await updateCountdowns(spotlight.id, characterSpotlight.id);
    else await updateCountdowns(spotlight.id);
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not progress countdowns`, err);
  }

  await addValue(holder, -1);
  const turn = combat.turns.findIndex(t => t.id === leader.id);
  return combat.update({ turn }, { direction: 1, worldTime: { delta: CONFIG.time.turnTime } });
}

async function deactivateCombatant(combat, id) {
  const turn = combat.turns.findIndex(t => t.id === id);
  if (turn !== combat.turn) return combat;
  if (!combat.turns[turn].isOwner && !game.user.isGM) return combat;
  return combat.update({ turn: null }, { direction: 0, worldTime: { delta: 0 } });
}

/* -------------------------------------------- */
/*  Tracker patches                             */
/* -------------------------------------------- */

const buildButtons = (pending, active) => {
  const buttons = Array.from({ length: pending }, () => ({
    icon: "fa-solid fa-circle-chevron-right",
    action: "activateCombatantTurn",
    tooltip: game.i18n.localize("DHLANCERINIT.StartTurn")
  }));
  if (active) {
    buttons.push({
      icon: "fa-solid fa-circle-xmark",
      action: "deactivateCombatantTurn",
      tooltip: game.i18n.localize("DHLANCERINIT.EndTurn")
    });
  }
  return buttons;
};

/** Collapse each group of living minions into one row led by the member holding the turn. */
function groupMinions(combat, turns) {
  const groups = new Map();
  const rows = [];
  for (const turn of turns) {
    if (!turn.groupKey || turn.isDefeated) {
      rows.push(turn);
      continue;
    }
    if (!groups.has(turn.groupKey)) {
      const group = { members: [] };
      groups.set(turn.groupKey, group);
      rows.push(group);
    }
    groups.get(turn.groupKey).members.push(turn);
  }
  return rows.map(row => {
    if (!row.members) return row;
    const { members } = row;
    if (members.length < 2) return members[0];
    const leader = members.find(m => m.active) ?? members[0];
    const combatant = combat.combatants.get(leader.id);
    const pending = groupPool(combatant);
    return {
      ...leader,
      name: `${combatant.actor?.name ?? leader.name} ×${members.length}`,
      pending,
      buttons: buildButtons(pending, leader.active)
    };
  });
}

const wrap = (proto, name, fn) => {
  const original = proto[name];
  proto[name] = function (...args) {
    return fn.call(this, original.bind(this), ...args);
  };
};

function patchTracker() {
  const Tracker = CONFIG.ui.combat;

  Tracker.PARTS.tracker.template = `${TEMPLATES}/tracker.hbs`;
  Tracker.PARTS.footer.template = `${TEMPLATES}/footer.hbs`;
  Tracker.DEFAULT_OPTIONS.classes = [...(Tracker.DEFAULT_OPTIONS.classes ?? []), "dh-lancer-initiative"];
  Object.assign(Tracker.DEFAULT_OPTIONS.actions, {
    activateCombatantTurn: function (event, target) {
      event.stopPropagation();
      const { combatantId } = target.closest("[data-combatant-id]").dataset;
      return activateCombatant(this.viewed, combatantId);
    },
    deactivateCombatantTurn: function (event, target) {
      event.stopPropagation();
      const { combatantId } = target.closest("[data-combatant-id]").dataset;
      return deactivateCombatant(this.viewed, combatantId);
    }
  });

  const proto = Tracker.prototype;

  wrap(proto, "_prepareTurnContext", async function (wrapped, combat, combatant, index) {
    const turn = await wrapped(combat, combatant, index);
    const pending = getValue(combatant);
    const buttons = buildButtons(pending, index === combat.turn);
    return { ...turn, css: `${turn.css} ${sideOf(combatant)}`, buttons, pending, groupKey: groupKey(combatant) };
  });

  wrap(proto, "_prepareTrackerContext", async function (wrapped, context, options) {
    await wrapped(context, options);
    context.spotlightRequests = [];
    const sort = game.settings.get(MODULE_ID, "sortTracker");
    const rank = t => (t.active ? 0 : t.pending === 0 ? 2 : 1);
    for (const key of ["allCharacters", "friendlies", "adversaries"]) {
      if (!context[key]) continue;
      context[key] = groupMinions(this.viewed, context[key]);
      if (sort) context[key] = context[key].toSorted((a, b) => rank(a) - rank(b));
    }
  });

  wrap(proto, "_getEntryContextOptions", function (wrapped) {
    const getCombatant = li => this.viewed.combatants.get(li.dataset.combatantId);
    const gm = () => game.user.isGM;
    return [
      {
        label: "DHLANCERINIT.AddActivation",
        icon: "fa-solid fa-plus",
        visible: gm,
        onClick: (_ev, li) => addMax(getCombatant(li), 1)
      },
      {
        label: "DHLANCERINIT.RemoveActivation",
        icon: "fa-solid fa-minus",
        visible: gm,
        onClick: (_ev, li) => addMax(getCombatant(li), -1)
      },
      {
        label: "DHLANCERINIT.UndoActivation",
        icon: "fa-solid fa-rotate-left",
        visible: gm,
        onClick: async (_ev, li) => {
          await deactivateCombatant(this.viewed, li.dataset.combatantId);
          await addValue(getCombatant(li), 1);
        }
      },
      ...wrapped().filter(o => !/Reroll|Clear$/.test(o.label))
    ];
  });

  // Macros and the system call this to hand out the spotlight; make it a toggle of the combatant's turn
  proto.setCombatantSpotlight = async function (combatantId) {
    const combat = this.viewed;
    if (combat?.combatant?.id === combatantId) return deactivateCombatant(combat, combatantId);
    return activateCombatant(combat, combatantId);
  };
  proto.clearTurn = async function () {
    return this.viewed?.update({ turn: null });
  };
}

/* -------------------------------------------- */
/*  Canvas: highlight the whole minion group    */
/* -------------------------------------------- */

const groupTokenIds = combat => {
  const current = combat?.combatant;
  if (!current) return new Set();
  return new Set(aliveMembers(current).map(m => m.tokenId));
};

function patchCanvas() {
  // The system's own token class overrides _refreshTurnMarker, so patch whichever class is in use
  const Token = CONFIG.Token.objectClass;
  const { TokenTurnMarker } = foundry.canvas.placeables.tokens;

  // Same as the system method, except every token in the acting group counts as having the turn
  Token.prototype._refreshTurnMarker = function () {
    const markersEnabled =
      CONFIG.Combat.settings.turnMarker.enabled &&
      this.document.turnMarker.mode !== CONST.TOKEN_TURN_MARKER_MODES.DISABLED;
    const spotlighted = game.settings
      .get(CONFIG.DH.id, CONFIG.DH.SETTINGS.gameSettings.SpotlightTracker)
      .spotlightedTokens.has(this.document.uuid);

    const combat = game.combat;
    const turnIsSet = typeof combat?.turn === "number";
    const isTurn = combat?.combatant?.tokenId === this.id || groupTokenIds(combat).has(this.id);
    const markerActive = markersEnabled && turnIsSet ? isTurn : spotlighted;

    if (markerActive) {
      if (!this.turnMarker) this.turnMarker = this.addChildAt(new TokenTurnMarker(this), 0);
      canvas.tokens.turnMarkers.add(this);
      this.turnMarker.draw();
    } else if (this.turnMarker) {
      canvas.tokens.turnMarkers.delete(this);
      this.turnMarker.destroy();
      this.turnMarker = null;
    }
  };

  wrap(foundry.documents.Combat.prototype, "_updateTurnMarkers", function (wrapped) {
    wrapped();
    if (!canvas.ready || !this.isView) return;
    for (const id of groupTokenIds(this)) canvas.tokens.get(id)?.renderFlags.set({ refreshTurnMarker: true });
  });
}

/* -------------------------------------------- */
/*  Squad colors                                */
/* -------------------------------------------- */

// Plain colors, reused in order when there are more squads than colors
const SQUAD_COLORS = ["#ff0000", "#0000ff", "#00ff00", "#ffff00", "#ff00ff", "#00ffff", "#ff8000", "#8000ff", "#ffffff"];

/** Set a squad color on a token (ring if it has one, otherwise a tint), or restore it when color is null. */
async function colorToken(token, color) {
  const original = token.getFlag(MODULE_ID, "original");
  const ring = token.ring.enabled;
  const useRing = ring && game.settings.get(MODULE_ID, "colorRing");
  const useTint = !ring && game.settings.get(MODULE_ID, "tintIcon");

  if (color && (useRing || useTint)) {
    const current = useRing ? token.ring.colors.ring?.toString() : token.texture.tint?.toString();
    if (original && current?.toLowerCase() === color) return;
    const update = useRing ? { "ring.colors.ring": color } : { "texture.tint": color };
    if (!original) {
      update[`flags.${MODULE_ID}.original`] = {
        ring: token.ring.colors.ring?.toString() ?? null,
        tint: token.texture.tint?.toString() ?? "#ffffff"
      };
    }
    return token.update(update);
  }

  if (!original) return;
  return token.update({
    "ring.colors.ring": original.ring,
    "texture.tint": original.tint,
    [`flags.${MODULE_ID}.-=original`]: null
  });
}

/** Give each squad of 2+ living minions its own color, and restore everything else (all of them if clear). */
async function syncSquadColors(combat, { clear = false } = {}) {
  if (!combat || !game.user.isActiveGM) return;
  const squads = new Map();
  if (!clear && combat.round > 0) {
    for (const c of combat.combatants) {
      if (!isMinion(c) || c.isDefeated) continue;
      const key = groupKey(c);
      squads.set(key, [...(squads.get(key) ?? []), c]);
    }
  }
  const colors = new Map();
  [...squads.keys()].sort().forEach((key, i) => {
    if (squads.get(key).length >= 2) colors.set(key, SQUAD_COLORS[i % SQUAD_COLORS.length]);
  });
  for (const c of combat.combatants) {
    if (!isMinion(c) || !c.token) continue;
    await colorToken(c.token, colors.get(groupKey(c)) ?? null);
  }
}

const queueColorSync = foundry.utils.debounce(combat => syncSquadColors(combat), 250);

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

Hooks.once("init", async () => {
  game.settings.register(MODULE_ID, "activationsFormula", {
    name: "DHLANCERINIT.Setting.formula.name",
    hint: "DHLANCERINIT.Setting.formula.hint",
    scope: "world",
    config: true,
    type: new foundry.data.fields.StringField({ initial: "1", blank: false }),
    onChange: () => game.combats?.render()
  });
  game.settings.register(MODULE_ID, "sortTracker", {
    name: "DHLANCERINIT.Setting.sort.name",
    hint: "DHLANCERINIT.Setting.sort.hint",
    scope: "world",
    config: true,
    type: new foundry.data.fields.BooleanField({ initial: true }),
    onChange: () => game.combats?.render()
  });

  for (const name of ["colorRing", "tintIcon"]) {
    game.settings.register(MODULE_ID, name, {
      name: `DHLANCERINIT.Setting.${name}.name`,
      hint: `DHLANCERINIT.Setting.${name}.hint`,
      scope: "world",
      config: true,
      type: new foundry.data.fields.BooleanField({ initial: true }),
      onChange: () => syncSquadColors(game.combat)
    });
  }

  await foundry.applications.handlebars.loadTemplates([`${TEMPLATES}/section.hbs`]);
  patchTracker();
  patchCanvas();
});

Hooks.on("combatStart", (combat, data) => {
  if (!game.user.isGM) return;
  data.turn = null;
  resetActivations(combat, data.round);
});

Hooks.on("combatRound", (combat, data, options) => {
  if (!game.user.isGM) return;
  data.turn = null;
  options.worldTime.delta = CONFIG.time.roundTime * options.direction;
  resetActivations(combat, data.round);
});

Hooks.on("updateCombatant", combatant => queueColorSync(combatant.parent));
Hooks.on("createCombatant", combatant => queueColorSync(combatant.parent));
Hooks.on("deleteCombatant", combatant => queueColorSync(combatant.parent));
Hooks.on("updateCombat", combat => queueColorSync(combat));
Hooks.on("deleteCombat", combat => syncSquadColors(combat, { clear: true }));
