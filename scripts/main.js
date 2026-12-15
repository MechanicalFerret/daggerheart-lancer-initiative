const MODULE_ID = "daggerheart-lancer-initiative";
const TEMPLATES = `modules/${MODULE_ID}/templates`;

/* -------------------------------------------- */
/*  Activation helpers                          */
/* -------------------------------------------- */

const defaultMax = combatant => {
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

const resetActivations = (combat, round) =>
  combat.update({
    combatants: combat.combatants.map(c => ({
      _id: c._id,
      [`flags.${MODULE_ID}.activations.value`]:
        round > 0 && !(combat.settings.skipDefeated && c.isDefeated) ? getMax(c) : 0
    }))
  });

/* -------------------------------------------- */
/*  Turn control                                */
/* -------------------------------------------- */

async function activateCombatant(combat, id) {
  const combatant = combat.combatants.get(id);
  if (!combatant || !getValue(combatant)) return combat;
  const mayAct = game.user.isGM || (combat.turn == null && combatant.isOwner);
  if (!mayAct) {
    ui.notifications.warn("DHLANCERINIT.WaitForTurn", { localize: true });
    return combat;
  }

  // Keep the system's per-spotlight countdown progression
  try {
    const { updateCountdowns } = game.system.api.applications.ui.DhCountdowns;
    const { spotlight, characterSpotlight } = CONFIG.DH.GENERAL.countdownProgressionTypes;
    if (combatant.actor?.type === "character") await updateCountdowns(spotlight.id, characterSpotlight.id);
    else await updateCountdowns(spotlight.id);
  } catch (err) {
    console.warn(`${MODULE_ID} | Could not progress countdowns`, err);
  }

  await addValue(combatant, -1);
  const turn = combat.turns.findIndex(t => t.id === id);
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
    const buttons = Array.from({ length: pending }, () => ({
      icon: "fa-solid fa-circle-chevron-right",
      action: "activateCombatantTurn",
      tooltip: game.i18n.localize("DHLANCERINIT.StartTurn")
    }));
    if (index === combat.turn) {
      buttons.push({
        icon: "fa-solid fa-circle-xmark",
        action: "deactivateCombatantTurn",
        tooltip: game.i18n.localize("DHLANCERINIT.EndTurn")
      });
    }
    return { ...turn, css: `${turn.css} ${sideOf(combatant)}`, buttons, pending };
  });

  wrap(proto, "_prepareTrackerContext", async function (wrapped, context, options) {
    await wrapped(context, options);
    context.spotlightRequests = [];
    if (!game.settings.get(MODULE_ID, "sortTracker")) return;
    const rank = t => (t.active ? 0 : t.pending === 0 ? 2 : 1);
    for (const key of ["allCharacters", "friendlies", "adversaries"]) {
      context[key] = context[key]?.toSorted((a, b) => rank(a) - rank(b));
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

  await foundry.applications.handlebars.loadTemplates([`${TEMPLATES}/section.hbs`]);
  patchTracker();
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
