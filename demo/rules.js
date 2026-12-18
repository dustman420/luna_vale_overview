// Luna Vale rules for the web demo. A line-for-line port of the game's C# (code/Rules, code/Cards):
// Format.cs, ValeAttr.cs (VALE_ATTR), ValeCast.cs (VALE_CAST), Gear.cs and Character.cs.
// All numbers and text come from the same JSON files the game reads (data/*.json).
// When a formula changes in the game, change it here too.
"use strict";

const Vale = (() => {
  // ---------- Data (ValeBook) ----------
  const Book = {
    stats: [], statByKey: {}, schools: {}, schoolOrder: [], spells: [], spellById: {},
    gear: null, slotById: {}, rarityById: {}, names: null, info: null,
  };

  async function load(base = "data/") {
    const get = (n) => fetch(base + n + ".json").then((r) => { if (!r.ok) throw new Error(n + ".json " + r.status); return r.json(); });
    const [stats, schools, spells, gear, names, info] = await Promise.all(["stats", "schools", "spells", "gear", "names", "info"].map(get));
    Book.stats = stats;
    Book.statByKey = Object.fromEntries(stats.map((s) => [s.key, s]));
    Book.schools = schools;
    Book.schoolOrder = Object.keys(schools);
    Book.gear = gear;
    Book.slotById = Object.fromEntries(gear.slots.map((s) => [s.id, s]));
    Book.rarityById = Object.fromEntries(gear.rarities.map((r) => [r.id, r]));
    Book.names = names;
    Book.info = info;
    // The spell list comes from each school's spell rows; combat numbers come from spells.json.
    const combat = new Map(spells.map((s) => [s.school + "|" + s.name, s]));
    Book.spells = [];
    for (const [school, def] of Object.entries(schools)) {
      for (const row of def.spells) {
        const spell = { ...(combat.get(school + "|" + row[0]) || { id: school + ":" + row[0], school, name: row[0] }) };
        spell.short = row[1] || "";
        spell.cast = row[2] || "";
        Book.spells.push(spell);
      }
    }
    Book.spellById = Object.fromEntries(Book.spells.map((s) => [s.id, s]));
    _blank = null;
  }

  const statName = (k) => Book.statByKey[k]?.name ?? k;
  const accent = (school) => Book.schools[school || ""]?.accent ?? "#c6b49a";
  const toneOf = (statKey) => Object.entries(Book.schools).find(([, v]) => v.align.includes(statKey))?.[0];
  const spellsOf = (school) => Book.spells.filter((s) => s.school === school);
  const slotType = (slot, id) => slot?.types.find((t) => t.id === id);

  // ---------- Format ----------
  // C# Math.Round defaults to banker's rounding (half to even); AwayFromZero is used where the game says so.
  function roundEven(x) {
    const r = Math.round(x);
    return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
  }
  const roundAway = (x) => Math.sign(x) * Math.round(Math.abs(x));
  const sep = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fixed = (n, d) => { const s = Math.abs(n).toFixed(d); return (n < 0 && +s !== 0 ? "-" : "") + s; };
  const trimZeros = (s) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);

  const Format = {
    whole: (n) => { const r = roundEven(n); return (r < 0 ? "-" : "") + sep(String(Math.abs(r))); },
    tenths: (n) => { const v = roundEven(n * 10) / 10; const [i, f] = fixed(v, 1).split("."); return (i.startsWith("-") ? "-" + sep(i.slice(1)) : sep(i)) + "." + f; },
    tenth: (n) => fixed(roundEven(n * 10) / 10, 1),
    seconds: (n) => trimZeros(fixed(roundEven(n * 100) / 100, 2)) + " sec",
    pct: (n) => Format.tenth(n * 100) + "%",
    compact(n) {
      const sign = n < 0 ? "−" : "";
      const abs = Math.abs(n);
      if (abs >= 1000) return sign + trimZeros(fixed(roundEven(abs / 100) / 10, 1)) + "k";
      if (Math.abs(abs - roundEven(abs)) < 0.05) return sign + roundEven(abs);
      return sign + fixed(abs, 1);
    },
    compactPct: (n) => trimZeros(fixed(roundEven(n * 1000) / 10, 1)) + "%",
    value(kind, v) {
      switch (kind) {
        case "pct": return Format.pct(v);
        case "whole": return Format.whole(v);
        case "sec": return Format.seconds(v);
        default: return Format.tenths(v);
      }
    },
    plural: (n, one, many) => (n === 1 ? one : many),
  };
  // .NET's custom formats ("0.00", "0.##") round the shortest decimal form half away from zero: 1.005 → "1.01".
  const decRound = (v, d) => { const s = Number(Math.abs(v).toPrecision(15)); return Math.sign(v) * Number(Math.round(Number(s + "e" + d)) + "e-" + d); };
  const twoDp = (v) => trimZeros(fixed(decRound(v, 2), 2)); // "0.##"

  // ---------- VALE_ATTR ----------
  class AttrSheet {
    constructor(rows) { this.rows = rows; this.byId = Object.fromEntries(rows.map((r) => [r.id, r])); }
    row(id) { return this.byId[id]; }
    get(id) { return this.byId[id]?.value ?? 0; }
  }
  AttrSheet.empty = new AttrSheet([]);

  function shown(row) {
    if (row.kind === "text") return row.text;
    if (row.unit === "×") return fixed(decRound(row.value, 2), 2) + row.unit;
    return Format.value(row.kind, row.value) + (row.unit || "");
  }

  let _blank = null;
  const blank = () => (_blank ??= computeAttrs(() => 0));
  const attrName = (id) => blank().row(id)?.name ?? id;
  const attrOrder = (id) => { const i = blank().rows.findIndex((r) => r.id === id); return i < 0 ? Infinity : i; };

  function attrBonus(id, amount) {
    const row = blank().row(id);
    const sign = amount < 0 ? "−" : "+";
    const abs = Math.abs(amount);
    if (id === "mana-regen") return sign + Format.compactPct(abs);
    if (row?.kind === "pct") return sign + Format.compactPct(abs);
    if (row?.kind === "sec") return `${sign}${twoDp(abs)} sec`;
    return sign + (abs >= 1000 ? Format.whole(abs) : twoDp(abs)) + (row?.unit ?? "");
  }

  function computeAttrs(raw, extra) {
    const n = (k) => { const v = raw(k); return v > 0 ? v : 1; };
    const g = (id) => (extra ? extra(id) : 0);
    const t = Format.tenth;
    const rows = [];
    const add = (id, cat, name, kind, value, calc, info, frame, unit) => {
      const bonus = g(id);
      if (bonus !== 0 && id !== "mana-regen") calc += ` Gear adds ${attrBonus(id, bonus).replace(/^\+/, "")}.`;
      rows.push({ id, cat, name, kind, value, calc, info, frame, unit });
    };

    const vol = n("volatility") / 50 + 1 + g("volatility-multiplier");
    const baseDamage = 1000 + n("force") * 100 * vol + g("base-damage");
    const ritual = (n("potency") / 100 + 1) * vol + g("ritual");
    const hexBase = 1000 + n("potency") * 25;

    add("base-damage", "Offensive", "Base Damage", "num", baseDamage,
      `1,000 + Force ${t(n("force"))} × 100 × volatility multiplier ${t(vol)}. Starts at 1,000.`,
      "Starts at 1,000, then adds Force × 100 × the volatility multiplier.");
    add("hexcraft", "Offensive", "Hexcraft", "num", (hexBase + baseDamage / 10) * ritual + g("hexcraft"),
      `(1,000 + Potency ${t(n("potency"))} × 25 + Base Damage ${Format.whole(baseDamage)} ÷ 10) × Ritual Strength ${t(ritual)}. The damage of curses and status effects.`,
      "(1,000 + Potency × 25 + Base Damage ÷ 10) × Ritual Strength. The damage of curses and status effects. Force plays a minor part, through Base Damage.");
    add("pierce", "Offensive", "Pierce", "pct", n("force") / 200 + g("pierce"),
      `Force ${t(n("force"))} ÷ 200. Share of damage that ignores reduction and shields.`,
      "Force ÷ 200. The share of damage that ignores reduction and shields.");
    add("push", "Offensive", "Push", "num", 200 + n("force") * 4 + g("push"),
      `200 + Force ${t(n("force"))} × 4. Speed a pushing spell knocks a 100 kg target back at; lighter things fly further, heavier less (by the square root of the mass ratio).`,
      "200 + Force × 4. How hard pushing spells knock targets back, in units per second for a 100 kg target. Lighter things fly further.", null, " u/sec");
    add("accuracy", "Offensive", "Accuracy", "pct", Math.min(1, n("clarity") / 200 + g("accuracy")),
      `Clarity ${t(n("clarity"))} ÷ 200, capped at 100%. Chance to hit a fast target.`,
      "Clarity ÷ 200, capped at 100%. Chance to hit a target that dodged.");

    add("hp", "Defensive", "HP", "num", 10000 + raw("defense") * 1000 + g("hp"),
      `10,000 + Defense ${t(raw("defense"))} × 1,000. Starts at 10,000. Uses the real stat, even at 0.`,
      "Starts at 10,000, then adds Defense × 1,000. Uses the real Defense, even at 0.");
    add("damage-reduction", "Defensive", "Damage Reduction", "pct", n("defense") / 250 + g("damage-reduction"),
      `Defense ${t(n("defense"))} ÷ 250.`, "Defense ÷ 250.");
    add("ward", "Defensive", "Ward Multiplier", "num", n("defense") / 100 + 1 + g("ward"),
      `Defense ${t(n("defense"))} ÷ 100, plus 1. Multiplier on defensive spells.`,
      "Defense ÷ 100, plus 1. Multiplier on defensive spells.");
    const statusRes = n("clarity") / 300 + g("status-resistance");
    add("status-resistance", "Defensive", "Status Resistance", "pct", statusRes,
      `Clarity ${t(n("clarity"))} ÷ 300. Ignores that share of status damage and resists the effect.`,
      "Clarity ÷ 300. Ignores that share of status damage and resists the effect.");
    add("evasion", "Defensive", "Evasion", "pct", n("speed") / 300 + g("evasion"),
      `Speed ${t(n("speed"))} ÷ 300. Chance to dodge incoming damage.`, "Speed ÷ 300. Chance to dodge incoming damage.");
    add("restoration", "Defensive", "Restoration", "num", n("recovery") / 200 + 1 + g("restoration"),
      `Recovery ${t(n("recovery"))} ÷ 200, plus 1. Multiplier on healing received.`, "Recovery ÷ 200, plus 1. Multiplier on healing received.");

    add("move-speed", "Movement", "Move Speed", "num", 190 * (1 + n("speed") / 200) + g("move-speed"),
      `190 × (1 + Speed ${t(n("speed"))} ÷ 200). Units per second on foot. Sprinting and crouching scale from this.`,
      "190 × (1 + Speed ÷ 200). Units per second on foot. Sprinting and crouching scale from this.", null, " u/sec");
    add("air-accel", "Movement", "Air Acceleration", "num", 2 * (1 + n("speed") / 100) + g("air-accel"),
      `2 × (1 + Speed ${t(n("speed"))} ÷ 100). How quickly they can steer while airborne.`,
      "2 × (1 + Speed ÷ 100). How quickly they can steer while airborne.");
    add("jump-height", "Movement", "Jump Height", "num", 1 + n("speed") / 200 + g("jump-height"),
      `1 + Speed ${t(n("speed"))} ÷ 200. Multiplies how high they jump: Base Jump Height × this.`,
      "1 + Speed ÷ 200. Multiplies how high they jump: Base Jump Height × (1 + Speed ÷ 200).", null, "×");

    const baseMana = 100000 + raw("reserve") * 10000 + g("mana");
    const regenPct = (1 + n("recovery") / 25) / 100;
    const regenGear = g("mana-regen");
    const regen = (1000 + baseMana * regenPct) * (1 + regenGear);
    add("mana", "Resources", "Mana", "num", baseMana,
      `100,000 + Reserve ${t(raw("reserve"))} × 10,000. Starts at 100,000. Uses the real stat, even at 0.`,
      "Starts at 100,000, then adds Reserve × 10,000. Uses the real Reserve, even at 0.");
    add("mana-overflow", "Resources", "Mana Overflow", "num", baseMana * 2,
      `Mana ${t(baseMana)} × 2. Mana past this explodes.`, "Twice base Mana. Mana past this explodes.");
    add("mana-regen", "Resources", "Mana Regen", "num", regen,
      `1,000 + Base Mana ${Format.whole(baseMana)} × ${Format.pct(regenPct)} ((1 + Recovery ${t(n("recovery"))} ÷ 25)%), every second.` +
        (regenGear !== 0 ? ` Gear raises it by ${Format.pct(regenGear)}.` : ""),
      "Every second, restores 1,000 plus (1 + Recovery ÷ 25)% of base mana. A new card refills in about 50 seconds; 100 Recovery refills in about 20.", null, "/sec");
    add("cooldown", "Resources", "Cooldown Reduction", "pct", n("recovery") / 200 + n("speed") / 400 + g("cooldown"),
      `Recovery ${t(n("recovery"))} ÷ 200 + Speed ${t(n("speed"))} ÷ 400.`, "Recovery ÷ 200 + Speed ÷ 400.");
    add("frugality", "Resources", "Frugality", "pct", n("efficiency") / 300 + g("frugality"),
      `Efficiency ${t(n("efficiency"))} ÷ 300. Lowers spell mana cost.`, "Efficiency ÷ 300. Lowers spell mana cost.");
    add("regulation", "Resources", "Regulation", "pct", n("efficiency") / 200 + g("regulation"),
      `Efficiency ${t(n("efficiency"))} ÷ 200. Lowers the effect of mana curses.`, "Efficiency ÷ 200. Lowers the effect of mana curses.");
    add("cast-reduction", "Resources", "Casting Time Reduction", "sec", n("speed") / 200 + n("efficiency") / 50 + g("cast-reduction"),
      `Speed ${t(n("speed"))} ÷ 200 + Efficiency ${t(n("efficiency"))} ÷ 50 seconds. Taken off each spell's casting time.`,
      "Speed ÷ 200 + Efficiency ÷ 50, in seconds. Taken off each spell's casting time.");

    add("ritual", "Skills", "Ritual Strength", "num", ritual,
      `(Potency ${t(n("potency"))} ÷ 100 + 1) × volatility multiplier ${t(vol)}. Multiplies buffs and curses and Hexcraft, and adds to Longevity.`,
      "(Potency ÷ 100 + 1) × the volatility multiplier. Multiplies buffs and curses and Hexcraft, and adds a quarter of itself to Longevity.");
    add("spell-size", "Skills", "Spell Size", "num", 1 + n("weaving") / 50 + g("spell-size"),
      `1 + Weaving ${t(n("weaving"))} ÷ 50. Starts at 1. Multiplies how big a spell is.`,
      "Starts at 1, then adds Weaving ÷ 50. Multiplies how big a spell is.", null, "×");
    add("chaining", "Skills", "Chaining", "num", n("weaving") / 40 + 1 + g("chaining"),
      `Weaving ${t(n("weaving"))} ÷ 40, plus 1. Different spells active at once.`, "Weaving ÷ 40, plus 1. Different spells active at once.");
    add("summoning", "Skills", "Summoning", "num", n("weaving") / 25 + 1 + g("summoning"),
      `Weaving ${t(n("weaving"))} ÷ 25, plus 1. Summons active at once. Counts toward Chaining.`,
      "Weaving ÷ 25, plus 1. Summons active at once. Counts toward Chaining.");
    add("longevity", "Skills", "Longevity", "num", (n("weaving") / 100 + 1) + ritual / 4 + g("longevity"),
      `(Weaving ${t(n("weaving"))} ÷ 100 + 1) + Ritual Strength ${t(ritual)} ÷ 4. Multiplies how long a lasting effect lasts.`,
      "(Weaving ÷ 100 + 1) + Ritual Strength ÷ 4. Multiplies how long a lasting effect lasts.");
    add("projectile-speed", "Skills", "Projectile Speed", "num", 1 + n("clarity") / 100 + g("projectile-speed"),
      `1 + Clarity ${t(n("clarity"))} ÷ 100. Multiplies how fast spells fly.`, "1 + Clarity ÷ 100. Multiplies how fast spells fly.", null, "×");

    add("elemental", "Archetypes", "Elemental Resonance", "num", n("resonance") / 100 + 1 + g("elemental"),
      `Resonance ${t(n("resonance"))} ÷ 100, plus 1. Multiplier on this school's spells.`, "Resonance ÷ 100, plus 1. Multiplier on this school's spells.");
    add("volatility-multiplier", "Archetypes", "Volatility Multiplier", "num", vol,
      `Volatility ${t(n("volatility"))} ÷ 50, plus 1. Multiplies damage and potency.`, "Volatility ÷ 50, plus 1. Multiplies damage and potency.");
    add("backfiring", "Archetypes", "Backfiring", "pct", Math.min(1, Math.max(0, n("volatility") / 100 - n("clarity") / 200)),
      `Volatility ${t(n("volatility"))} ÷ 100 − Clarity ${t(n("clarity"))} ÷ 200. Clamped from 0% to 100%. Only Clarity lowers it.`,
      "Volatility ÷ 100 − Clarity ÷ 200, clamped from 0% to 100%. Only Clarity lowers it.", "fire");
    add("sanity", "Archetypes", "Sanity", "pct", statusRes - n("volatility") / 200 + g("sanity"),
      `Status Resistance ${Format.pct(statusRes)} − Volatility ${t(n("volatility"))} ÷ 200. Below zero, status effects land more easily.`,
      "Status Resistance − Volatility ÷ 200. Below zero, status effects land more easily.", "fire");
    add("acuity", "Archetypes", "Acumen", "pct", n("knowledge") / 200 + g("acuity"),
      `Knowledge ${t(n("knowledge"))} ÷ 200. Experience gain.`, "Knowledge ÷ 200. Experience gain.");
    const index = n("knowledge") / 25 + 3;
    add("spell-index", "Archetypes", "Spell Index", "whole", roundAway(index) + g("spell-index"),
      `Knowledge ${t(n("knowledge"))} ÷ 25 + 3 = ${t(index)}, rounded to ${roundAway(index)}. Spells that can be equipped.`,
      "Knowledge ÷ 25, plus 3, rounded to a whole number. Spells that can be equipped.");

    return new AttrSheet(rows);
  }

  // ---------- VALE_CAST ----------
  function scaled(what, power) {
    if (power === 1) return what;
    const inverse = 1 / power;
    if (power < 1 && Math.abs(inverse - Math.round(inverse)) < 1e-6) return `${what} ÷ ${Math.round(inverse)}`;
    const s = Math.abs(power - Math.round(power)) < 1e-6 ? String(Math.round(power)) : Format.tenths(power);
    return `${what} × ${s}`;
  }

  function figure(f) {
    f.suffix ??= "";
    f.compact = f.kind === "pct" ? Format.compactPct(f.value) : f.kind === "sec" ? Format.compact(f.value) + "s" : Format.compact(f.value) + f.suffix;
    const amt = f.kind === "pct" ? Format.pct(f.value) : f.kind === "whole" ? Format.whole(f.value) : f.kind === "sec" ? Format.seconds(f.value) : Format.tenths(f.value);
    f.amount = amt + (f.kind === "sec" ? "" : f.suffix);
    f.title = ({ "HP damage": "Damage", "Mana drain": "Mana Drain" }[f.name] ?? f.name) + (f.perSecond ? "/sec" : "");
    return f;
  }

  const hasNumbers = (s) => s.power != null || (s.hits && s.hits.length > 0);

  function computeCast(spell, school, sheet) {
    if (!spell || !hasNumbers(spell)) return null;
    const num = Format.tenths, pct = Format.pct, secs = Format.seconds;
    const same = spell.school === school;
    const echo = same ? sheet.get("elemental") : 1;
    const frug = Math.min(1, Math.max(0, sheet.get("frugality")));
    const cdr = Math.min(1, Math.max(0, sheet.get("cooldown")));
    const baseDamage = sheet.get("base-damage");
    const tick = spell.tick ? ", every second, on each target it catches" : "";
    const figs = [];

    if (spell.hits?.length) {
      for (const hit of spell.hits) {
        const fromId = hit.from || "base-damage";
        const fromName = attrName(fromId);
        const source = sheet.get(fromId);
        const byId = hit.by || "elemental";
        const hasBy = byId !== "none";
        const byName = hasBy ? attrName(byId) : null;
        const mult = hasBy ? sheet.get(byId) : 1;
        const part = scaled(fromName, hit.power) + (hasBy ? ` × ${byName}` : "");
        const partCalc = scaled(`${fromName} ${num(source)}`, hit.power) + (hasBy ? ` × ${byName} ${num(mult)}` : "");
        let calc = same ? `${partCalc} × Elemental Resonance ${num(echo)}.` : `${partCalc}. Elemental Resonance stays off, because this card is ${school}.`;
        if (spell.tick && hit.name === "HP damage") calc += " Damage Reduction resists it, less the share Pierce ignores, then Status Resistance reduces what remains.";
        if (spell.tick && hit.name === "Mana drain") calc += " Regulation reduces it, then Status Resistance reduces what remains.";
        figs.push(figure({
          name: hit.name, mark: hit.name === "HP damage" ? "Bleed" : hit.name === "Mana drain" ? "Drain" : "Damage", kind: "num",
          value: source * hit.power * mult * echo, perSecond: !!spell.tick, onCard: true,
          base: `${part}, then × Elemental Resonance when the caster's school is ${spell.school}${tick}.`, calc,
        }));
      }
    } else {
      const power = spell.power ?? 0;
      figs.push(figure({
        name: "Damage", mark: "Damage", kind: "num", value: baseDamage * power * echo, onCard: true,
        base: `${power} × Base Damage, then × Elemental Resonance when the caster's school is ${spell.school}.`,
        calc: same ? `Base Damage ${num(baseDamage)} × ${power} × Elemental Resonance ${num(echo)}.`
          : `Base Damage ${num(baseDamage)} × ${power}. Elemental Resonance stays off, because this card is ${school}.`,
      }));
    }

    if (spell.sized) {
      const size = sheet.get("spell-size");
      figs.push(figure({ name: "Spell Size", mark: "Size", kind: "num", value: size, suffix: "×", onCard: true,
        base: "1 + Weaving ÷ 50. Multiplies how big the spell is.", calc: sheet.row("spell-size")?.calc ?? `Spell Size ${num(size)}.` }));
    }

    const fx = spell.fx;
    if (fx && fx.kind === "bolt" && fx.speed > 0) {
      const mult = sheet.row("projectile-speed") ? sheet.get("projectile-speed") : 1;
      figs.push(figure({ name: "Speed", mark: "Speed", kind: "num", value: fx.speed * mult, suffix: " u/sec", onCard: false,
        base: `${num(fx.speed)} u/sec × Projectile Speed.`, calc: `${num(fx.speed)} u/sec × Projectile Speed ${num(mult)} = ${num(fx.speed * mult)} u/sec.` }));
    }

    {
      const pierce = sheet.get("pierce");
      const sp = spell.pierce || 0;
      const mult = sp > 0 ? sp : 1;
      figs.push(figure({ name: "Pierce", mark: "Pierce", kind: "pct", value: pierce * mult, onCard: sp > 0,
        base: sp > 0 ? `Pierce × ${sp}. Ignores that share of the target's Damage Reduction.` : "The caster's Pierce. Ignores that share of the target's Damage Reduction.",
        calc: sp > 0 ? `Pierce ${pct(pierce)} × ${sp} = ${pct(pierce * mult)}.` : `Pierce ${pct(pierce)}.` }));
    }

    if (spell.push > 0) {
      const push = sheet.get("push");
      figs.push(figure({ name: "Push", mark: "Push", kind: "num", value: push * spell.push, onCard: true,
        base: spell.push === 1 ? "The caster's Push. Knocks the target back." : `Push × ${spell.push}. Knocks the target back.`,
        calc: spell.push === 1 ? `Push ${num(push)} u/sec.` : `Push ${num(push)} × ${spell.push} = ${num(push * spell.push)} u/sec.` }));
    }

    const mana = spell.mana || 0;
    figs.push(figure({ name: "Mana Cost", mark: "Mana", kind: "num", value: mana * (1 - frug), onCard: true,
      base: `${num(mana)} × (1 − Frugality).`, calc: `${num(mana)} × (1 − ${pct(frug)} Frugality).` }));

    const castTime = spell.castTime || 0;
    const reduction = sheet.get("cast-reduction");
    const cast = Math.max(0, castTime - reduction);
    figs.push(figure({ name: "Casting time", mark: "CastTime", kind: "sec", value: cast, onCard: cast > 0,
      base: castTime > 0 ? `${secs(castTime)} − Casting Time Reduction. It does not go below 0.` : "Instant. No casting time.",
      calc: castTime > 0 ? `${secs(castTime)} − Casting Time Reduction ${secs(reduction)} = ${secs(cast)}.` : "Instant." }));

    const cooldown = spell.cooldown || 0;
    const cd = cooldown * (1 - cdr);
    figs.push(figure({ name: "Cooldown", mark: "Cooldown", kind: "sec", value: cd, onCard: true,
      base: `${secs(cooldown)} × (1 − Cooldown Reduction).`, calc: `${secs(cooldown)} × (1 − ${pct(cdr)} Cooldown Reduction) = ${secs(cd)}.` }));

    if (spell.duration > 0) {
      const longevity = sheet.get("longevity");
      const dur = spell.duration * longevity;
      figs.push(figure({ name: "Duration", mark: "Duration", kind: "sec", value: dur, onCard: true,
        base: `Base Duration ${secs(spell.duration)} × Longevity.`, calc: `Base Duration ${secs(spell.duration)} × Longevity ${num(longevity)} = ${secs(dur)}.` }));
    }
    return figs;
  }

  // ---------- Gear ----------
  function pickWeighted(weights) {
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return 0;
    let roll = Math.random() * total;
    for (let i = 0; i < weights.length; i++) { roll -= weights[i]; if (roll < 0) return i; }
    return weights.length - 1;
  }
  const randInt = (n) => Math.floor(Math.random() * n);

  function rollCount(lo, hi, odds) {
    const steps = Math.max(0, hi - lo);
    const table = odds && odds.length ? odds : Book.gear.odds.count;
    const weights = [];
    for (let i = 0; i <= steps; i++) {
      if (table.length === steps + 1) { weights.push(table[i]); continue; }
      const u = steps === 0 ? 0 : (i / steps) * (table.length - 1);
      const a = Math.floor(u);
      const b = Math.min(table.length - 1, a + 1);
      weights.push(table[a] * (1 - (u - a)) + table[b] * (u - a));
    }
    return lo + pickWeighted(weights);
  }

  function titleOf(item, type) {
    if (item.name && item.name.trim()) return item.name;
    const baseName = type?.name ?? "Gear";
    const names = Book.names;
    if (item.rarity === "base" || item.rarity === "unique") return baseName;
    const tier = names.tiers.find((t) => t.toLowerCase() === String(item.rarity).toLowerCase());
    if (!tier) return baseName;
    const stats = Book.stats;
    const count = (s) => (item.rolls?.[s.key] ?? 0) + (type && s.key === type.stat ? 1 : 0);
    const ranked = stats.filter((s) => count(s) > 0).sort((a, b) => count(b) - count(a)); // stable
    const prefix = ranked.length > 1 ? names.prefixes[tier]?.[ranked[1].name] : ranked.length === 1 ? names.single[tier] : null;
    const starsOf = (s) => item.stars?.[s.key] ?? 0;
    const starred = stats.filter((s) => starsOf(s) > 0).sort((a, b) => starsOf(b) - starsOf(a) || count(b) - count(a));
    const suffix = starred.length ? names.suffixes[tier]?.[starred[0].name] : null;
    return [prefix, baseName, suffix].filter(Boolean).join(" ");
  }

  const _values = new WeakMap();
  function evaluate(item) {
    if (_values.has(item)) return _values.get(item);
    const slot = Book.slotById[item.slot];
    const type = slotType(slot, item.type);
    const rarity = Book.rarityById[item.rarity];
    const title = titleOf(item, type);
    let v;
    if (!type || !rarity || rarity.id === "base") {
      v = { slot, type, rarity, lines: [], attrs: [], power: 0, title };
    } else {
      const start = slot.start > 0 ? slot.start : 6;
      const starMult = 1 + Book.gear.odds.star / 100;
      const lines = [];
      for (const stat of Book.stats) {
        const extra = item.rolls?.[stat.key] ?? 0;
        const flat = stat.key === type.stat ? start + extra * 2 : extra * 2;
        if (flat <= 0) continue;
        const stars = item.stars?.[stat.key] ?? 0;
        const exact = flat * Math.pow(starMult, stars);
        const amount = roundAway(exact);
        if (amount > 0) lines.push({ key: stat.key, name: stat.name, amount, exact, stars });
      }
      const values = Book.gear.attrs.values;
      const attrs = Object.entries(item.attrs || {})
        .filter(([k, u]) => u > 0 && k in values)
        .map(([k, u]) => ({ id: k, name: attrName(k), boosts: item.boosts?.[k] ?? 0, amount: values[k] * u }))
        .sort((a, b) => attrOrder(a.id) - attrOrder(b.id));
      attrs.forEach((a) => (a.shown = attrBonus(a.id, a.amount)));
      v = { slot, type, rarity, lines, attrs, power: lines.reduce((s, l) => s + l.amount, 0), title };
    }
    v.bonus = (key) => v.lines.find((l) => l.key === key)?.amount ?? 0;
    v.attrBonus = (id) => v.attrs.find((a) => a.id === id)?.amount ?? 0;
    _values.set(item, v);
    return v;
  }
  const starCount = (item) => Object.values(item.stars || {}).reduce((a, b) => a + b, 0);

  function rollAttrs(item, type, rarity) {
    const range = rarity.attrs;
    if (!range || range.length !== 2 || range[1] <= 0) return;
    const book = Book.gear.attrs;
    const role = book.roles[type.stat || ""] || { star: [], listed: [] };
    const pool = Object.keys(book.values);
    const weight = (id) => (role.star.includes(id) ? book.star : role.listed.includes(id) ? book.listed : book.other) * (book.scale?.[id] ?? 1);
    const cap = (id) => book.caps?.[id] ?? Infinity;
    const picked = [];
    const count = Math.min(pool.length, rollCount(range[0], range[1], book.count));
    for (let i = 0; i < count; i++) {
      const key = pool[pickWeighted(pool.map(weight))];
      pool.splice(pool.indexOf(key), 1);
      picked.push(key);
      item.attrs[key] = 1;
    }
    if (!picked.length) return;
    const boost = (id) => {
      if (1 + (item.boosts[id] ?? 0) >= cap(id)) return false;
      const mults = book.boost?.[id] ?? [1];
      item.attrs[id] += mults.length === 0 ? 1 : mults[randInt(mults.length)];
      item.boosts[id] = (item.boosts[id] ?? 0) + 1;
      return true;
    };
    if (book.mode === "each") {
      const each = rarity.eachBoosts?.length === 2 ? rarity.eachBoosts : rarity.boosts;
      if (!each || each.length !== 2) return;
      for (const id of picked) for (let n = rollCount(each[0], each[1], book.count); n > 0 && boost(id); n--);
      return;
    }
    const b = rarity.boosts;
    if (!b || b.length !== 2) return;
    for (let n = rollCount(b[0], b[1], book.count); n > 0; n--) {
      const open = picked.filter((id) => 1 + (item.boosts[id] ?? 0) < cap(id));
      if (!open.length) break;
      boost(open[randInt(open.length)]);
    }
  }

  function roll(slot, type, rarity) {
    const item = { slot: slot.id, type: type.id, rarity: rarity.id, name: null, rolls: {}, stars: {}, attrs: {}, boosts: {} };
    if (!rarity.stats || rarity.id === "base" || rarity.id === "unique") return item;
    const odds = Book.gear.odds;
    const stats = Book.stats;
    const extras = Math.max(0, rollCount(rarity.stats[0], rarity.stats[1]) - 1);
    const statWeights = stats.map((s) => (s.key === type.stat ? odds.own : odds.other));
    for (let i = 0; i < extras; i++) {
      const key = stats[pickWeighted(statWeights)].key;
      item.rolls[key] = (item.rolls[key] ?? 0) + 1;
    }
    const starTable = odds.stars[rarity.id] ?? [1, 0, 0, 0];
    const starTotal = Math.min(rarity.stars?.[1] ?? 3, Math.max(rarity.stars?.[0] ?? 0, pickWeighted(starTable)));
    const present = stats.map((s) => s.key).filter((k) => k === type.stat || k in item.rolls);
    const presentWeights = present.map((k) => (k === type.stat ? odds.own : odds.other));
    for (let i = 0; i < starTotal; i++) {
      const key = present[pickWeighted(presentWeights)];
      item.stars[key] = (item.stars[key] ?? 0) + 1;
    }
    rollAttrs(item, type, rarity);
    return item;
  }

  function rollRandom() {
    const book = Book.gear;
    const slot = book.slots[randInt(book.slots.length)];
    const type = slot.types[randInt(slot.types.length)];
    const drops = book.rarities.filter((r) => r.id in book.odds.drop);
    const rarity = drops.length ? drops[pickWeighted(drops.map((r) => book.odds.drop[r.id]))] : book.rarities[1];
    return roll(slot, type, rarity);
  }

  function rarityBlurb(r) {
    const look = r.look ? r.look[0].toUpperCase() + r.look.slice(1) : "";
    let rolls = "Any number of rolls";
    const s = r.stats;
    if (s) rolls = s[0] === 0 && s[1] === 0 ? "No rolls" : s[0] === s[1] ? `${s[0]} ${Format.plural(s[0], "roll", "rolls")}` : `${s[0]} to ${s[1]} rolls`;
    let stars = "any number of stars";
    const t = r.stars;
    if (t) stars = t[0] === 0 && t[1] === 0 ? "no stars" : t[0] === t[1] ? `${t[0]} ${Format.plural(t[0], "star", "stars")}` : t[0] === 0 ? `up to ${t[1]} stars` : `${t[0]} to ${t[1]} stars`;
    const span = (x, one, many) => (x[0] === x[1] ? `${x[0]} ${Format.plural(x[0], one, many)}` : `${x[0]} to ${x[1]} ${many}`);
    const attrs = r.attrs?.length === 2 && r.attrs[1] > 0
      ? ` ${span(r.attrs, "attribute", "attributes")}` + (r.boosts?.length === 2 && r.boosts[1] > 0 ? `, with ${span(r.boosts, "boost", "boosts")}.` : ".")
      : "";
    return `${look}. ${rolls}, ${stars}.${attrs}` + (r.note ? " " + r.note : "");
  }

  // ---------- Character ----------
  const POINTS = 200, STEP = 5, BASE_CAP = 100, TOTAL_CAP = 200, START_RESONANCE = 15;
  const baseFloor = (k) => (k === "resonance" ? START_RESONANCE : 0);
  const startingBase = () => Object.fromEntries(Book.stats.map((s) => [s.key, baseFloor(s.key)]));

  class Character {
    constructor(data = {}) {
      this.id = data.id || Math.random().toString(16).slice(2, 14);
      this.name = data.name || "Unnamed";
      this.school = data.school || Book.schoolOrder[0];
      this.saved = !!data.saved;
      this.base = { ...startingBase(), ...(data.base || {}) };
      this.bag = (data.bag || []).map((i) => ({ name: null, rolls: {}, stars: {}, attrs: {}, boosts: {}, ...i }));
      this.worn = { ...(data.worn || {}) };
      this.portrait = data.portrait ?? null;
      this.changed();
    }
    toJSON() { return { id: this.id, name: this.name, school: this.school, saved: this.saved, base: this.base, bag: this.bag, worn: this.worn, portrait: this.portrait }; }

    get schoolDef() { return Book.schools[this.school]; }
    get isMaster() { return this.baseOf("resonance") >= BASE_CAP; }
    get spent() { return Book.stats.reduce((a, s) => a + Math.max(0, this.baseOf(s.key) - baseFloor(s.key)), 0); }
    get pointsLeft() { return POINTS - this.spent; }
    get power() { return Book.stats.reduce((a, s) => a + this.total(s.key), 0); }
    get title() { return this.isMaster ? `${this.school} Master` : this.school; }

    baseOf(k) { return this.base[k] ?? 0; }
    isAligned(k) { return this.schoolDef?.align.includes(k) ?? false; }
    wornIn(slotId) { const i = this.worn[slotId]; return i != null && i >= 0 && i < this.bag.length ? this.bag[i] : null; }
    get wornItems() { return Object.values(this.worn).filter((i) => i >= 0 && i < this.bag.length).map((i) => this.bag[i]); }

    alignmentBonus(k) {
      if (!this.isAligned(k)) return 0;
      const res = Math.min(TOTAL_CAP, Math.max(START_RESONANCE, this.baseOf("resonance") + this.gearBonus("resonance") + this.masterBonus("resonance")));
      return 15 + roundAway(((res - START_RESONANCE) * 35) / 85);
    }
    masterBonus(k) { return this.isMaster && !this.isAligned(k) ? 5 : 0; }
    gearBonus(k) { return this.wornItems.reduce((a, it) => a + evaluate(it).bonus(k), 0); }
    gearAttr(id) { return this.wornItems.reduce((a, it) => a + evaluate(it).attrBonus(id), 0); }

    total(k) {
      if (k in this._totals) return this._totals[k];
      return (this._totals[k] = Math.min(TOTAL_CAP, this.baseOf(k) + this.gearBonus(k) + this.alignmentBonus(k) + this.masterBonus(k)));
    }

    sources(k) {
      const out = [`Base ${this.baseOf(k)}`];
      for (const it of this.wornItems) { const b = evaluate(it).bonus(k); if (b > 0) out.push(`${evaluate(it).title} +${b}`); }
      const al = this.alignmentBonus(k); if (al > 0) out.push(`${this.school} alignment +${al}`);
      const m = this.masterBonus(k); if (m > 0) out.push(`Mastery +${m}`);
      return out;
    }

    get sheet() {
      if (this._sheet) return this._sheet;
      const rows = computeAttrs((k) => this.total(k), (id) => this.gearAttr(id)).rows.slice();
      const align = this.schoolDef?.align ?? [];
      const text = align.length === 0 ? "None" : align.map((k) => `${statName(k)} +${this.alignmentBonus(k)}`).join(" · ");
      const at = rows.findIndex((r) => r.id === "volatility-multiplier");
      rows.splice(at < 0 ? rows.length : at, 0, {
        id: "alignment", cat: "Archetypes", name: "Alignment", kind: "text", text,
        calc: `${this.school}. Resonance ${this.total("resonance")}. The bonus is 15 + (Resonance − 15) × 35 ÷ 85: +15 at 15, +50 at 100, +91 at 200.`,
      });
      return (this._sheet = new AttrSheet(rows));
    }

    castOf(spell) {
      if (!spell) return null;
      if (spell.id in this._casts) return this._casts[spell.id];
      return (this._casts[spell.id] = computeCast(spell, this.school, this.sheet));
    }

    changed() { this._totals = {}; this._casts = {}; this._sheet = null; }

    canRaise(k) { return !this.saved && this.baseOf(k) + STEP <= BASE_CAP && this.spent + STEP <= POINTS; }
    canLower(k) { return !this.saved && this.baseOf(k) - STEP >= baseFloor(k); }
    bump(k, dir) {
      if (dir > 0 ? !this.canRaise(k) : !this.canLower(k)) return;
      this.base[k] = this.baseOf(k) + dir * STEP;
      this.changed();
    }
  }

  return {
    Book, load, statName, accent, toneOf, spellsOf, Format, shown, attrBonus, computeAttrs, computeCast, AttrSheet,
    evaluate, starCount, roll, rollRandom, rarityBlurb, Character, startingBase,
    POINTS, STEP, BASE_CAP, TOTAL_CAP, START_RESONANCE,
  };
})();
