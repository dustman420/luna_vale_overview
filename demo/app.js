// Luna Vale book, web demo. Mirrors the game's book UI (code/UI/*.razor) on top of rules.js.
// Cards live in this browser only (localStorage). Nothing is sent anywhere.
"use strict";
{
  const V = Vale;
  const F = V.Format;
  const $app = document.getElementById("app");
  const $dock = document.getElementById("dock");
  const $dialog = document.getElementById("dialog");
  const KEY = "lunavale.demo.cards.v1";
  const UPLOADS = "lunavale.demo.portraits.v1";
  const BUILT_IN = ["asuka.png", "konpaku2.jpeg", "smugg.jpg", "killua2.jpg", "domo.jpg", "dusty1.png", "whodare.jpg"];
  const PORTRAIT_DIR = "../portraits/";

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  let cards = [];
  let uploads = store.get(UPLOADS, []);
  let seed = [];
  const save = () => { if (!store.set(KEY, cards)) say("This browser would not save. Changes last until you close the page."); };

  // ---------- UI state (ValeUi) ----------
  const ui = {
    view: "cards", cardId: null, cardTab: "card", infoId: "stats", spellId: null, spellFromCard: false,
    hintKey: null, openItem: null, slotFilter: null, picking: false, message: "", draftName: "", dialog: null,
  };
  const card = () => cards.find((c) => c.id === ui.cardId) || null;
  function go(view) { ui.view = view; ui.spellId = null; ui.hintKey = null; ui.openItem = null; ui.slotFilter = null; ui.picking = false; ui.message = ""; render(true); }
  function openCard(c) { ui.cardId = c?.id ?? null; ui.cardTab = "card"; ui.picking = false; ui.openItem = null; ui.slotFilter = null; ui.hintKey = null; ui.message = ""; ui.view = c ? "detail" : "cards"; render(true); }
  function say(t) { ui.message = t; }
  function confirmBox(title, body, yes, danger, onYes) { ui.dialog = { title, body, yes, danger, onYes }; renderDialog(); }

  // ---------- Icons (ValeIcon shapes, 32×32) ----------
  const P = (d, eo) => `<path fill="currentColor"${eo ? ' fill-rule="evenodd"' : ""} d="${d}"/>`;
  const L = (d, w = 2.2) => `<path fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
  const LS = (w, ...ds) => ds.map((d) => L(d, w)).join("");
  const ICONS = {
    Air: L("M3 11h15c4 0 4-6-1-6-2.5 0-3 2.2-1.2 3M3 16h22M5 21h11c4 0 4 6-1 6-2.5 0-3-2.2-1.2-3"),
    Fire: P("M17 3c1 4-3 6-3 6s2 1 2 4c2-2 6-1 6 4a8 8 0 1 1-15.5-2c1-4 5-6 6-12 1 3 3.5 4 4.5 0z"),
    Water: P("M16 3s-8 9-8 15a8 8 0 0 0 16 0c0-6-8-15-8-15z"),
    Nature: P("M16 2C10 10 6 16 6 20c0 5 4 8 9 9l1 3 1-3c5-1 9-4 9-9 0-4-4-10-10-18z") +
      `<path fill="none" stroke="#0c0b10" stroke-width="2.2" stroke-linecap="round" d="M16 9v16M16 15l-5 3M16 15l5 3M16 21l-3.5 2.5M16 21l3.5 2.5"/>`,
    Arcane: P("M16 2l3.4 9.4H29l-7.8 5.6L24.2 27 16 21.2 7.8 27l3-9.9L3 11.4h9.6z"),
    hp: P("M16 28S5 20.5 5 13a6.2 6.2 0 0 1 11-3.8A6.2 6.2 0 0 1 27 13C27 20.5 16 28 16 28z"),
    mana: P("M16 2l2.2 9.2L27.5 13l-9.3 1.8L16 24l-2.2-9.2L4.5 13l9.3-1.8z"),
    star: P("M16 3l3.6 8.2L28 12.4l-6.4 5.6L23.4 27 16 22.4 8.6 27l1.8-9L4 12.4l8.4-1.2z"),
    moon: P("M22 3.2c-1.4 2.6-2.2 5.8-2.2 9.4 0 6.6 2.6 11.2 6.6 13.8C18.2 28.4 10 23.2 10 14.6 10 7.2 15.8 2.2 22 3.2z"),
    Damage: P("M14.2 2h3.6L19.2 16.2h-6.4zM8 17.4h16v2.4H8zM14.7 19.8h2.6V30h-2.6z"),
    Bleed: P("M16 18.2S7.2 13 7.2 8.6A4.5 4.5 0 0 1 16 6.5 4.5 4.5 0 0 1 24.8 8.6C24.8 13 16 18.2 16 18.2zM16 21c1.5 1.4 2.3 2.8 1.2 4.8-1.7-1.3-2.5-3-1.2-4.8z"),
    Mana: P("M16 2l2.2 9.2L27.5 13l-9.3 1.8L16 24l-2.2-9.2L4.5 13l9.3-1.8z"),
    Drain: P("M4 9h20v14H4V9zm2.2 2.2v9.6h15.6V11.2H6.2zM26 12.5h3v7h-3zM7.4 18.6h4.4v2.4H7.4z", true),
    Cooldown: P("M8 3h16v4.2L18 16l6 8.8V29H8v-4.2L14 16 8 7.2V3zm2.4 2.2v.6L16 12.4 21.6 5.8v-.6H10.4zM10.4 24.6V26.8h11.2v-2.2L16 19.2l-5.6 5.4z", true),
    Pierce: P("M16 2.4 28 7.2v8.2c0 6.4-5 11.2-12 14.6C9 26.6 4 21.8 4 15.4V7.2L16 2.4zm-1.1 6.3 4.1 5.1-3.1 1 4.3 8-5.1-6.2 3.3-1.1-3.5-6.8z", true),
    Size: P("M16 2a14 14 0 1 0 0 28 14 14 0 0 0 0-28zm0 4.2a9.8 9.8 0 1 1 0 19.6 9.8 9.8 0 0 1 0-19.6zm0 4a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 0 0 0-11.6zm0 3.6a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z", true),
    CastTime: P("M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26zm1.2 6v7.6l4.8 2.8-1.2 2L15 18V9h2.2z", true),
    Speed: P("M14 8l10 8-10 8v-5H4v-6h10z") + L("M27 9v14", 2),
    Push: P("M14 8l10 8-10 8v-5H4v-6h10z"),
    Duration: L("M16 4.6a11.4 11.4 0 1 1-8.2 3.4", 2.4) + P("M5.4 3.6l1.2 7.2 6.6-2.4z") +
      `<circle cx="16" cy="16.4" r="5" fill="none" stroke="currentColor" stroke-width="1.5"/>` + L("M16 13.6v3.1l2.1 1.3", 1.4),
    head: LS(1.8, "M8 18v-1c0-5 3.2-9 8-9s8 4 8 9v1", "M6 18h20", "M11 18v3h10v-3"),
    body: LS(1.8, "M12 5h8l3 8-3 2v10h-8V15l-3-2z"),
    hands: LS(1.8, "M9 16c0-3 1.6-5 3.2-5 1.4 0 2 .8 2.4 2 .4-1.2 1.2-2 2.6-2 1.8 0 3.2 2 3.2 5v6c0 2.2-1.6 3.4-3.4 3.4h-4.6C10.4 25.4 9 24.2 9 22z"),
    feet: LS(1.8, "M8 18c1.5-7 3.5-11 6-11h3c1.5 5 3.2 7 7 7v5H8z"),
    weapon: LS(1.8, "M18 4l2 2-9 16-3-1z", "M8 22l-2 6 6-2"),
    necklace: LS(1.8, "M7 10c1 8 4.5 12 9 12s8-4 9-12", "M16 22v3", "M12 25h8"),
    ring: LS(1.8, "M16 11a5 5 0 1 0 .1 0", "M16 6l1.6 3.2h-3.2z"),
    bracelet: LS(1.8, "M8 12h16v9H8z", "M8 15h16", "M8 18h16"),
    gem: LS(1.8, "M16 4l8 8-8 16L8 12z"),
    artifact: LS(1.8, "M16 4l3.2 6.4L26 12l-5 4.4L22.4 24 16 20.4 9.6 24 11 16.4 6 12l6.8-1.6z"),
  };
  const icon = (name, cls = "icon") => ICONS[name] ? `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true">${ICONS[name]}</svg>` : "";
  const stars = (n) => (n > 0 ? `<span class="stars">${icon("star", "star").repeat(n)}</span>` : "");

  // ---------- Pieces ----------
  const portraitUrl = (p) => {
    if (!p) return null;
    if (p.startsWith("up:")) return uploads.find((u) => u.id === p)?.url ?? null;
    return PORTRAIT_DIR + encodeURIComponent(p);
  };
  function art(c, extra = "") {
    const url = portraitUrl(c.portrait);
    if (url) return `<div class="art ${extra}" style="background-image:url('${esc(url)}')" role="img" aria-label="${esc(c.name)}"></div>`;
    return `<div class="art ${extra}"><span class="mono">${esc((c.name || "?").slice(0, 1).toUpperCase())}</span></div>`;
  }

  function radar(c, labeled) {
    const stats = V.Book.stats, n = stats.length, S = 100, R = labeled ? 33 : 46, cx = 50, cy = 50;
    const at = (i, v, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; const d = (Math.min(Math.max(v, 0), V.TOTAL_CAP) / V.TOTAL_CAP) * r; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; };
    const poly = (fn) => stats.map((s, i) => at(i, fn(s, i), R).map((x) => x.toFixed(2)).join(",")).join(" ");
    let svg = `<svg class="radar ${labeled ? "big" : "small"}" viewBox="0 0 ${S} ${S}" aria-hidden="true">`;
    for (const ring of [50, 100, 150, 200]) svg += `<polygon points="${poly(() => ring)}" fill="none" stroke="${ring === 100 ? "rgba(107,33,168,.9)" : "rgba(232,215,176,.16)"}" stroke-width="${ring === 100 ? 0.45 : 0.3}"/>`;
    stats.forEach((s, i) => { const [x, y] = at(i, 200, R); svg += `<line x1="50" y1="50" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" stroke="rgba(232,215,176,.16)" stroke-width="0.3"/>`; });
    if (stats.some((s) => c.total(s.key) > c.baseOf(s.key))) {
      const pts = poly((s) => c.total(s.key));
      svg += `<polygon points="${pts}" fill="none" stroke="rgba(226,204,255,.25)" stroke-width="2"/><polygon points="${pts}" fill="rgba(196,150,255,.46)" stroke="#e2ccff" stroke-width="0.5"/>`;
    }
    const bp = poly((s) => c.baseOf(s.key));
    svg += `<polygon points="${bp}" fill="none" stroke="rgba(107,33,168,.25)" stroke-width="2.2"/><polygon points="${bp}" fill="rgba(79,16,140,.88)" stroke="#6b21a8" stroke-width="0.55"/>`;
    if (labeled) stats.forEach((s, i) => { const [x, y] = at(i, 200, R + 7); svg += `<text x="${x.toFixed(2)}" y="${(y + 1.2).toFixed(2)}" text-anchor="middle">${esc(s.short)}</text>`; });
    return svg + "</svg>";
  }

  // The rarity's text look: a shining class, or its plain colour. Wrapped in its own span so it never clashes with the element's classes.
  const rarityName = (r, text) => (r?.shine ? `<span class="rt-${esc(r.shine)}">${esc(text)}</span>` : `<span style="color:${esc(r?.text)}">${esc(text)}</span>`);

  // ---------- Screens ----------
  function cardFace(c, mini) {
    const sheet = c.sheet;
    const acc = V.accent(c.school);
    let h = `<${mini ? "button type=\"button\"" : "div"} class="face ${mini ? "mini" : "large"} s-${esc(c.school)} ${c.isMaster ? "night" : ""}" style="color:${acc}" ${mini ? `data-act="open-card" data-id="${esc(c.id)}" aria-label="Open ${esc(c.name)}"` : ""}>`;
    h += `<div class="ribbon">${icon(c.school)}<span class="title">${esc(c.title)}</span>${c.saved ? "" : `<span class="tag">Draft</span>`}<span class="atk">${c.power}</span></div>`;
    h += art(c);
    h += `<div class="plate"><span class="nm">${esc(c.name)}</span>${mini ? radar(c, false) : ""}</div>`;
    if (!mini) {
      h += `<div class="meters">
        <span class="pool">${icon("hp", "icon hp")}${F.whole(sheet.get("hp"))} HP</span>
        <span class="pool">${icon("mana", "icon mana")}${F.whole(sheet.get("mana"))} Mana</span>
        <span class="pool">${F.tenth(sheet.get("base-damage"))} Base Damage</span>
        <span class="pool">${F.tenth(sheet.get("hexcraft"))} Hexcraft</span>
        <span class="pool">${V.shown(sheet.row("damage-reduction"))} Damage Reduction</span></div>`;
      h += `<p class="fine">Overflow explodes past ${F.whole(sheet.get("mana-overflow"))} Mana.</p>`;
      h += radar(c, true);
      h += `<div class="legend"><i class="swatch base"></i>Base, to ${V.BASE_CAP}<i class="swatch gear"></i>Bonus</div>`;
      h += statList(c);
      h += `<div class="sheet"><h4 class="subhead">Spells</h4>${V.spellsOf(c.school).map((s) => spellRow(s, c)).join("")}</div>`;
    }
    return h + (mini ? "</button>" : "</div>");
  }

  function statList(c) {
    let h = `<div class="build">`, cat = null;
    for (const stat of V.Book.stats) {
      if (stat.cat !== cat) { cat = stat.cat; h += `<h4 class="subhead">${esc(cat)}</h4>`; }
      const total = c.total(stat.key), bonus = total - c.baseOf(stat.key);
      const tone = V.accent(V.toneOf(stat.key) ?? c.school);
      const shine = { volatility: "shine-fire", knowledge: "shine-gold", resonance: "shine-school" }[stat.key] || "";
      const marked = stat.key === "resonance" || c.isAligned(stat.key);
      const capped = total >= V.BASE_CAP ? "capped" : "";
      h += `<div class="statrow ${stat.danger ? "danger-row" : ""}">
        <button type="button" class="statname ${shine} ${capped}" style="color:${tone}" data-act="hint" data-key="${stat.key}" aria-expanded="${ui.hintKey === stat.key}">${marked ? icon(c.school) : ""}<span>${esc(stat.name)}</span></button>
        <div class="statval ${capped}"><span class="statbase">${c.baseOf(stat.key)}</span><span class="statbonus">${bonus > 0 ? "+" + bonus : ""}</span><span class="stattotal" style="color:${V.accent(c.school)}">${total}</span><span class="capslot">${total >= V.BASE_CAP ? icon("star", "icon capstar") : ""}</span></div>`;
      if (!c.saved) h += `<button type="button" class="step" data-act="bump" data-key="${stat.key}" data-dir="-1" ${c.canLower(stat.key) ? "" : "disabled"} aria-label="Lower ${esc(stat.name)}">−</button><button type="button" class="step" data-act="bump" data-key="${stat.key}" data-dir="1" ${c.canRaise(stat.key) ? "" : "disabled"} aria-label="Raise ${esc(stat.name)}">+</button>`;
      h += `</div>`;
      if (ui.hintKey === stat.key) h += `<div class="hint ${stat.danger ? "danger-hint" : ""}"><span>${esc(stat.hint)}</span>${c.sources(stat.key).map((l) => `<span class="source">${esc(l)}</span>`).join("")}</div>`;
      else if (stat.danger) h += `<p class="hint danger-hint">Danger. Spells can backfire.</p>`;
      if (stat.key === "resonance" && c.isMaster) h += `<p class="hint">Master of ${esc(c.school)}.</p>`;
    }
    return h + "</div>";
  }

  function spellRow(spell, c) {
    const figs = c ? c.castOf(spell) : null;
    let h = `<button type="button" class="spell" data-act="spell" data-id="${esc(spell.id)}" data-from="${c ? 1 : 0}"><span class="sp ${spell.rarity === "legendary" ? "legendary" : ""}">${esc(spell.name)}</span><span class="sd">${esc(spell.short)}</span>`;
    if (figs) h += `<span class="sfig">${figs.filter((f) => f.onCard).map((f) => `<span class="fchip m-${f.mark}" title="${esc(f.title + " " + f.amount)}">${icon(f.mark)}${esc(f.compact)}${f.perSecond ? `<span class="turn">/s</span>` : ""}</span>`).join("")}</span>`;
    return h + `</button>`;
  }

  function attrList(c) {
    const groups = new Map();
    for (const r of c.sheet.rows) { if (!groups.has(r.cat)) groups.set(r.cat, []); groups.get(r.cat).push(r); }
    let h = `<div class="attrs">`;
    for (const [cat, rows] of groups) {
      h += `<section class="attrcat"><h4 class="subhead">${esc(cat)}</h4>`;
      for (const r of rows) {
        const gear = r.kind === "text" ? 0 : c.gearAttr(r.id);
        h += `<div class="attr"><span class="attrname ${r.frame ? "shine-" + r.frame : ""}" style="color:${V.accent(c.school)}">${esc(r.name)}</span>
          <div class="attrline"><span class="attrval ${r.kind !== "text" && r.value < 0 ? "neg" : ""}">${esc(V.shown(r))}</span>${gear ? `<span class="attrgear">(${esc(V.attrBonus(r.id, gear))})</span>` : ""}</div>
          <span class="attrcalc">${esc(r.calc)}</span></div>`;
      }
      h += `</section>`;
    }
    return h + "</div>";
  }

  function gearBoard(c) {
    const cols = [["Armor", ["armor", "weapon"]], ["Jewelry", ["jewelry", "artifact"]]];
    let h = `<div class="loadout"><div class="gearboard">`;
    for (const [title, groups] of cols) {
      h += `<div class="gearcol"><h4 class="subhead">${title}</h4>`;
      for (const slot of V.Book.gear.slots.filter((s) => groups.includes(s.group))) {
        const item = c.wornIn(slot.id);
        const v = item && V.evaluate(item);
        h += `<div class="slot ${item ? "r-" + esc(item.rarity) : "empty"} ${ui.slotFilter === slot.id ? "filtering" : ""} ${item?.rarity === "unique" ? "nightsky" : ""}" data-act="slot" data-slot="${slot.id}" role="button" tabindex="0" aria-pressed="${ui.slotFilter === slot.id}">
          <div class="slothead">${icon(slot.id, "glyph")}<span class="slotname">${esc(slot.name)}</span>${item ? `${item.rarity === "lunar" ? icon("moon", "icon lunarcrest") : ""}${stars(V.starCount(item))}<span class="slotpip">${v.power}</span>` : ""}</div>`;
        if (!item) h += `<span class="slotempty">Empty</span>`;
        else h += `<span class="slotitem">${rarityName(v.rarity, v.title)}</span><span class="slotlook">Always ${esc(V.statName(v.type.stat))}</span><button type="button" class="tiny" data-act="unequip" data-slot="${slot.id}">Unequip</button>`;
        h += `</div>`;
      }
      h += `</div>`;
    }
    h += `</div>`;

    const filter = ui.slotFilter ? V.Book.slotById[ui.slotFilter] : null;
    const worn = new Set(Object.values(c.worn));
    const rows = c.bag.map((item, index) => ({ item, index, worn: worn.has(index) }))
      .filter((r) => !filter || r.item.slot === filter.id)
      .sort((a, b) => (b.worn - a.worn) || (V.evaluate(b.item).power - V.evaluate(a.item).power) || (a.index - b.index));
    h += `<div class="bagwrap"><div class="baghead"><h4 class="subhead">${esc(filter?.name ?? "Inventory")}</h4><div class="row"><button type="button" class="ghost" data-act="roll">Roll a piece</button><button type="button" class="ghost" data-act="roll-lunar">Roll a Lunar</button></div></div>`;
    if (!rows.length) h += `<p class="slotempty">${filter ? `Nothing for ${esc(filter.name)}.` : "No gear yet. Roll a piece to start."}</p>`;
    h += `<div class="bag">`;
    for (const r of rows) {
      h += `<button type="button" class="piece r-${esc(r.item.rarity)} ${r.worn ? "worn" : ""} ${ui.openItem === r.index ? "open" : ""} ${r.item.rarity === "unique" ? "nightsky" : ""}" data-act="item" data-index="${r.index}" aria-label="${esc(V.evaluate(r.item).title)}">${stars(V.starCount(r.item))}${icon(r.item.slot, "glyph")}${r.item.rarity === "lunar" ? icon("moon", "icon lunarcrest") : ""}<span class="pip">${V.evaluate(r.item).power}</span></button>`;
    }
    h += `</div>`;
    if (ui.openItem != null && ui.openItem < c.bag.length) {
      const item = c.bag[ui.openItem], v = V.evaluate(item);
      h += `<div class="pieced r-${esc(item.rarity)}"><div class="rarehead"><h3 class="h3">${rarityName(v.rarity, v.title)}</h3>${item.rarity === "lunar" ? icon("moon", "icon lunarcrest") : ""}</div>
        <span class="slotlook">${esc(`${v.rarity.name} · ${v.slot.name} · power ${v.power}`)}</span>`;
      if (!v.lines.length) h += `<span>No stat rolls.</span>`;
      for (const l of v.lines) h += `<span>${esc(l.name)} +${l.stars > 0 ? F.tenth(l.exact) : l.amount}${l.stars > 0 ? ` · ${l.stars} ${F.plural(l.stars, "star", "stars")}` : ""}</span>`;
      for (const a of v.attrs) h += `<span class="attrroll">${esc(a.name)} ${esc(a.shown)}${a.boosts > 0 ? ` · ${a.boosts} ${F.plural(a.boosts, "boost", "boosts")}` : ""}</span>`;
      h += `<div class="row">${c.wornIn(item.slot) !== item ? `<button type="button" class="ghost" data-act="equip" data-index="${ui.openItem}">Equip</button>` : ""}<button type="button" class="tiny" data-act="discard" data-index="${ui.openItem}">Discard</button></div></div>`;
    }
    return h + `</div></div>`;
  }

  function portraitPicker(c) {
    let h = `<div class="portraits"><p class="fine">Pick a portrait, or upload your own PNG or JPG. Uploads stay in this browser.</p><div class="shots">`;
    h += `<button type="button" class="shot none ${c.portrait == null ? "on" : ""}" data-act="portrait" data-file="">None</button>`;
    for (const f of BUILT_IN) h += `<button type="button" class="shot ${c.portrait === f ? "on" : ""}" data-act="portrait" data-file="${esc(f)}" aria-label="${esc(f)}">${art({ portrait: f, name: f })}</button>`;
    for (const u of uploads) h += `<button type="button" class="shot ${c.portrait === u.id ? "on" : ""}" data-act="portrait" data-file="${esc(u.id)}" aria-label="Uploaded portrait">${art({ portrait: u.id, name: "U" })}</button>`;
    h += `</div><label class="ghost upload">Upload an image<input type="file" id="upload" accept="image/png,image/jpeg,image/webp" hidden></label></div>`;
    return h;
  }

  function detail(c) {
    let h = `<div class="detail"><div class="tabs">${[["card", "Card"], ["attributes", "Attributes"], ["gear", "Gear"]].map(([id, label]) => `<button type="button" class="tab ${ui.cardTab === id ? "on" : ""}" data-act="tab" data-tab="${id}">${label}</button>`).join("")}</div>`;
    h += `<div class="tools"><button type="button" class="ghost ${ui.picking ? "on" : ""}" data-act="portraits">Portrait</button>${c.saved ? `<button type="button" class="tiny" data-act="reset-card">Reset</button>` : ""}</div>`;
    if (ui.picking) h += portraitPicker(c);
    if (!c.saved && ui.cardTab === "card") {
      h += `<div class="chips">${V.Book.schoolOrder.map((n) => `<button type="button" class="chip ${c.school === n ? "on" : ""}" style="${c.school === n ? "" : "color:" + V.accent(n)}" data-act="school" data-school="${esc(n)}">${icon(n)}<span>${esc(n)}</span></button>`).join("")}</div>`;
    }
    h += ui.cardTab === "attributes" ? attrList(c) : ui.cardTab === "gear" ? gearBoard(c) : cardFace(c, false);
    h += `<div class="stack wipe"><p class="danger-hint">Delete card erases the school, stats, gear and inventory. It asks twice and cannot be undone.</p><button type="button" class="danger" data-act="delete-card">Delete card</button></div></div>`;
    return h;
  }

  function newCard() {
    let h = `<div class="newcard"><label class="subhead" for="draftName">Name</label><input id="draftName" class="find" maxlength="32" placeholder="Their name" value="${esc(ui.draftName)}" autocomplete="off"><h4 class="subhead">School</h4>`;
    for (const name of V.Book.schoolOrder) {
      const s = V.Book.schools[name];
      h += `<button type="button" class="schooltile face s-${esc(name)}" style="color:${s.accent}" data-act="create" data-school="${esc(name)}"><span class="crest">${icon(name)}</span><span class="schooltext"><span class="sname">${esc(name)}</span><span class="screed">${esc(s.creed)}</span><span class="salign">${esc(s.align.map(V.statName).join(" · "))}</span></span></button>`;
    }
    return h + `</div>`;
  }

  function infoPages() {
    const B = V.Book;
    if (ui.spellId) {
      const spell = B.spellById[ui.spellId];
      const caster = ui.spellFromCard ? card() : null;
      if (!spell) return `<p class="lede">That spell is not in the book.</p>`;
      const leg = spell.rarity === "legendary";
      let h = `<div class="chapter"><h2 class="h2 ${leg ? "legendary" : ""}" style="color:${leg ? "#e2b340" : V.accent(spell.school)}">${esc(spell.name)}</h2>
        <p class="lede">${esc(spell.school)}${spell.tag ? " · " + (leg ? "Legendary " : "") + esc(spell.tag) : ""}</p><p class="para">${esc(spell.short)}</p><p class="para">${esc(spell.cast)}</p>`;
      const base = V.computeCast(spell, spell.school, V.AttrSheet.empty);
      h += `<section class="attrcat"><h4 class="subhead">Base</h4>`;
      h += base ? base.map((f) => `<div class="figline m-${f.mark}">${icon(f.mark)}<span class="attrcalc">${esc(f.title)}: ${esc(f.base)}</span></div>`).join("") : `<span class="attrcalc">Combat numbers are not set yet.</span>`;
      h += `</section>`;
      const figs = caster?.castOf(spell);
      if (figs) h += `<section class="attrcat"><h4 class="subhead">${esc(caster.name)}</h4>${figs.map((f) => `<div class="figline m-${f.mark}">${icon(f.mark)}<span class="attrval">${esc(f.amount)} ${esc(f.title)}</span></div><span class="attrcalc">${esc(f.calc)}</span>`).join("")}</section>`;
      return h + `<button type="button" class="wide" data-act="close-spell">Back</button></div>`;
    }
    const chapters = B.info.chapters.map((c) => [c.id, c.title]).concat([["schools", "Schools"], ["spells", "Spells"], ["gear", "Gear"], ["names", "Names"]]);
    let h = `<div class="chips">${chapters.map(([id, t]) => `<button type="button" class="chip ${ui.infoId === id ? "on" : ""}" data-act="info" data-id="${id}">${esc(t)}</button>`).join("")}</div><div class="chapter">`;
    switch (ui.infoId) {
      case "schools":
        h += `<h2 class="h2">Schools</h2><p class="lede">Five schools. Each one adds a violet bonus to two stats: +15 at the starting 15 Resonance, rising evenly with Resonance to +50 at 100 and about +91 at 200. A master, at 100 base Resonance, also gains +5 on every other stat. The total still stops at 200. A master's card uses the night sky.</p>`;
        for (const name of B.schoolOrder) {
          const s = B.schools[name];
          h += `<div class="band"><div class="bandhead" style="color:${s.accent}">${icon(name)}<span class="bandname">${esc(name)}</span></div><p class="creedline">${esc(s.creed)}</p><p class="catblurb">${esc(s.about)}</p><p class="para">Alignment: ${esc(s.align.map(V.statName).join(" and "))}.</p><h4 class="subhead">Starter Spells</h4>`;
          h += V.spellsOf(name).filter((sp) => sp.rarity !== "legendary").map((sp) => `<div class="pair"><b>${esc(sp.name)}</b><span class="para">${esc(sp.short)}</span></div>`).join("");
          h += `<h4 class="subhead">Mastery</h4><p class="para">${esc(s.mastery)}</p></div>`;
        }
        break;
      case "spells":
        h += `<h2 class="h2">Spells</h2><p class="lede">Grouped by school. A spell with combat numbers shows them when a card casts it.</p>`;
        for (const name of B.schoolOrder) h += `<div class="bandhead" style="color:${V.accent(name)}">${icon(name)}<span class="bandname">${esc(name)}</span></div>` + V.spellsOf(name).map((s) => spellRow(s, null)).join("");
        break;
      case "gear": {
        h += `<h2 class="h2">Gear</h2><p class="lede">Eleven rarities. An empty slot is bare.</p>` + B.gear.rules.map((r) => `<p class="rule">• ${esc(r)}</p>`).join("");
        const groups = new Map();
        for (const s of B.gear.slots) { if (!groups.has(s.group)) groups.set(s.group, []); groups.get(s.group).push(s); }
        for (const [g, slots] of groups) {
          h += `<h4 class="subhead">${esc(g[0].toUpperCase() + g.slice(1))}</h4>`;
          h += slots.map((s) => `<div class="slotline">${icon(s.id, "glyph")}<div class="pair"><b>${esc(s.name)}</b><span class="para">${esc(s.types.map((t) => `${t.name} (${V.statName(t.stat)})`).join(", "))}.</span></div></div>`).join("");
        }
        h += `<h4 class="subhead">Rarities</h4>`;
        h += B.gear.rarities.map((r) => `<div class="entry rareline"><div class="rarehead"><h3 class="h3">${rarityName(r, r.name)}</h3>${r.id === "lunar" ? icon("moon", "icon lunarcrest") : ""}${r.id === "unique" ? icon("star", "icon uniquestar") : ""}</div><p class="para">${esc(V.rarityBlurb(r))}</p></div>`).join("");
        break;
      }
      case "names": {
        const n = B.names, tiers = n.tiers.filter((t) => t !== "Base");
        h += `<h2 class="h2">Names</h2><p class="lede">A prefix and a suffix are taken from the item's tier and its rolls. Unique items keep their own name.</p><p class="para">The prefix uses the second-highest rolled stat. The guaranteed stat counts as one roll. If only one stat was rolled, the prefix is that tier's one-stat word. The suffix uses the stat with the most stars. If that item has no stars, there is no suffix. A tie keeps the earlier stat in the list.</p>`;
        h += `<div class="band"><h4 class="subhead">One stat</h4><div class="scroll"><table><thead><tr><th>Tier</th><th>Prefix</th></tr></thead><tbody>${tiers.map((t) => `<tr><td>${esc(t)}</td><td>${esc(n.single[t] ?? "—")}</td></tr>`).join("")}</tbody></table></div></div>`;
        for (const t of tiers) h += `<div class="band"><h4 class="subhead">${esc(t)}</h4><div class="scroll"><table><thead><tr><th>Stat</th><th>Prefix</th><th>Suffix</th></tr></thead><tbody>${n.stats.map((s) => `<tr><td>${esc(s)}</td><td>${esc(n.prefixes[t]?.[s] ?? "—")}</td><td>${esc(n.suffixes[t]?.[s] ?? "—")}</td></tr>`).join("")}</tbody></table></div></div>`;
        break;
      }
      default: {
        const ch = B.info.chapters.find((c) => c.id === ui.infoId) ?? B.info.chapters[0];
        if (!ch) break;
        const copy = Object.fromEntries(ch.categories.flatMap((c) => c.stats).map((s) => [s.key, s]));
        h += `<h2 class="h2">${esc(ch.title)}</h2><p class="lede">${esc(ch.lede)}</p>` + (ch.rules || []).map((r) => `<p class="rule">• ${esc(r)}</p>`).join("");
        const byCat = new Map();
        for (const s of B.stats) { if (!byCat.has(s.cat)) byCat.set(s.cat, []); byCat.get(s.cat).push(s); }
        for (const [cat, list] of byCat) {
          h += `<div class="band"><span class="bandname">${esc(cat)}</span><p class="catblurb">${esc(ch.categories.find((c) => c.name === cat)?.text)}</p>`;
          h += list.map((s) => { const t = copy[s.key]; return `<div class="entry ${s.danger ? "danger" : ""}"><h3 class="h3">${esc(s.name)}</h3><p class="para">${esc(t?.text ?? s.hint)}</p>${t?.affects ? `<p class="affects">${esc(t.affects)}</p>` : ""}</div>`; }).join("");
          h += `</div>`;
        }
        h += `<h2 class="h2">Attributes</h2><p class="lede">A stat at 0 counts as 1 in these formulas. HP and Mana use the real stat, even at 0. Attribute rolls on worn gear add straight to the attribute after its formula.</p>`;
        const rows = V.computeAttrs(() => 0).rows, cats = new Map();
        for (const r of rows) { if (!cats.has(r.cat)) cats.set(r.cat, []); cats.get(r.cat).push(r); }
        for (const [cat, list] of cats) {
          h += `<div class="band"><span class="bandname">${esc(cat)}</span>` + list.map((r) => `<div class="entry ${r.frame === "fire" ? "danger" : ""}"><h3 class="h3">${esc(r.name)}</h3><p class="para">${esc(r.info)}</p></div>`).join("");
          if (cat === "Archetypes") h += `<div class="entry"><h3 class="h3">Alignment</h3><p class="para">The school's two stats. Each is +15 at the starting 15 Resonance, rising evenly with Resonance to +50 at 100 and about +91 at 200. Gear that adds Resonance counts.</p></div>`;
          h += `</div>`;
        }
      }
    }
    return h + `</div>`;
  }

  // ---------- Page ----------
  function heading() {
    if (ui.view === "new") return "New card";
    if (ui.view === "detail") return card()?.name ?? "Cards";
    if (ui.view === "info") return ui.spellId ? V.Book.spellById[ui.spellId]?.name ?? "Spell" : "Info";
    return "Cards";
  }
  function lede() {
    const c = card();
    switch (ui.view) {
      case "new": return "Name them and choose their school. The school locks when you save.";
      case "detail":
        if (!c) return "";
        return ui.cardTab === "gear" ? "Equip pieces from the inventory. Empty slots stay bare."
          : ui.cardTab === "attributes" ? "A stat at 0 counts as 1 in these equations. HP and Mana still use the real stat."
          : c.saved ? c.schoolDef.creed : "Five points at a time, up to 100 in a stat. Save locks the school and the base.";
      case "info":
        if (ui.spellId) { const sp = V.Book.spellById[ui.spellId]; const caster = ui.spellFromCard ? c : null; return caster ? `${caster.name} · ${caster.school}` : sp?.school ?? ""; }
        return "Shared notes. Open a chapter.";
      default: return cards.length ? "Strongest first: base plus bonus." : `No cards yet. Each card starts with ${V.START_RESONANCE} Resonance and ${V.POINTS} points.`;
    }
  }

  function render(top) {
    const scroll = window.scrollY;
    const c = card();
    if (ui.view === "detail" && !c) ui.view = "cards";
    let h = `<h1 class="h1">${esc(heading())}</h1><p class="lede">${esc(lede())}</p><div class="tools">`;
    if (ui.view === "cards" || ui.view === "info") h += `<div class="tabs"><button type="button" class="tab ${ui.view === "cards" ? "on" : ""}" data-act="go" data-view="cards">Cards</button><button type="button" class="tab ${ui.view === "info" ? "on" : ""}" data-act="go" data-view="info">Info</button></div>`;
    if (ui.view === "cards") h += `<button type="button" class="ghost" data-act="new">New card</button><button type="button" class="tiny" data-act="reset-demo">Restore example cards</button>`;
    if (ui.view === "info" && ui.spellId) h += `<button type="button" class="ghost" data-act="close-spell">Back</button>`;
    if (ui.view === "new" || ui.view === "detail") h += `<button type="button" class="ghost" data-act="go" data-view="cards">Home</button>`;
    h += `</div><div class="stage">`;
    if (ui.view === "cards") h += `<div class="cardgrid">${cards.slice().sort((a, b) => b.power - a.power || a.name.localeCompare(b.name)).map((x) => cardFace(x, true)).join("")}</div>`;
    else if (ui.view === "new") h += newCard();
    else if (ui.view === "detail") h += detail(c);
    else h += infoPages();
    h += `</div>${ui.message ? `<p class="msg" role="status">${esc(ui.message)}</p>` : ""}`;
    $app.innerHTML = h;
    // Dock: points left and Save, for a draft card outside the gear tab.
    if (ui.view === "detail" && c && !c.saved && ui.cardTab !== "gear") {
      $dock.hidden = false;
      $dock.innerHTML = `<div class="points"><span class="points-n">${c.pointsLeft}</span><span class="points-l">points left</span></div><button type="button" class="primary" data-act="lock">Save base stats</button>`;
    } else { $dock.hidden = true; $dock.innerHTML = ""; }
    document.body.classList.toggle("docked", !$dock.hidden);
    window.scrollTo(0, top ? 0 : scroll);
  }

  function renderDialog() {
    const d = ui.dialog;
    if (!d) { $dialog.close?.(); $dialog.innerHTML = ""; return; }
    $dialog.innerHTML = `<form method="dialog" class="sheetbox"><h2 class="h2">${esc(d.title)}</h2><p class="body">${esc(d.body)}</p><button type="button" class="${d.danger ? "danger" : "primary"}" data-act="dialog-yes">${esc(d.yes)}</button><button type="button" class="wide" data-act="dialog-no">Cancel</button></form>`;
    if (!$dialog.open) $dialog.showModal();
  }

  // ---------- Actions ----------
  function touch(c) { c.changed(); save(); }
  const actions = {
    go: (el) => go(el.dataset.view),
    new: () => { ui.draftName = ""; go("new"); setTimeout(() => document.getElementById("draftName")?.focus(), 0); },
    "open-card": (el) => openCard(cards.find((c) => c.id === el.dataset.id)),
    create(el) {
      const name = (document.getElementById("draftName")?.value || "").trim() || "Unnamed";
      const c = new V.Character({ name, school: el.dataset.school });
      cards.push(c); save(); openCard(c);
    },
    tab: (el) => { ui.cardTab = el.dataset.tab; ui.picking = false; render(); },
    portraits: () => { ui.picking = !ui.picking; render(); },
    portrait: (el) => { const c = card(); c.portrait = el.dataset.file || null; save(); render(); },
    school: (el) => { const c = card(); if (c.saved) return; c.school = el.dataset.school; touch(c); render(); },
    hint: (el) => { ui.hintKey = ui.hintKey === el.dataset.key ? null : el.dataset.key; render(); },
    bump: (el) => { const c = card(); c.bump(el.dataset.key, +el.dataset.dir); save(); render(); },
    lock() {
      const c = card(), left = c.pointsLeft;
      const extra = left > 0 ? `${left} points stay unspent.` : `All ${V.POINTS} points are spent.`;
      confirmBox("Lock these base stats?", `${extra} The school and these stats stay locked until you reset.`, "Save and lock", false, () => { c.saved = true; touch(c); render(); });
    },
    "reset-card"() {
      const c = card();
      confirmBox(`Reset ${c.name}?`, `This clears base stats back to ${V.START_RESONANCE} Resonance and returns ${V.POINTS} points. You can change the school before saving again. Gear and the portrait stay.`, "Reset", true, () => { c.saved = false; c.base = V.startingBase(); touch(c); render(); });
    },
    "delete-card"() {
      const c = card();
      confirmBox(`Delete ${c.name}'s card?`, "This clears the school, stats, spells, gear and inventory.", "Continue", true, () =>
        setTimeout(() => confirmBox("Delete it for sure?", `${c.name} will lose this card completely.`, "Delete card", true, () => { cards = cards.filter((x) => x !== c); save(); openCard(null); }), 0));
    },
    "reset-demo"() {
      confirmBox("Restore the example cards?", "This puts Asuka, Konpaku and Juno back as they were and removes every card made here.", "Restore", true, () => { cards = seed.map((d) => new V.Character(d)); save(); render(); });
    },
    slot: (el) => { ui.slotFilter = ui.slotFilter === el.dataset.slot ? null : el.dataset.slot; ui.openItem = null; render(); },
    unequip: (el) => { const c = card(); delete c.worn[el.dataset.slot]; touch(c); render(); },
    item: (el) => { const i = +el.dataset.index; ui.openItem = ui.openItem === i ? null : i; render(); },
    equip: (el) => { const c = card(), i = +el.dataset.index; c.worn[c.bag[i].slot] = i; touch(c); render(); },
    discard(el) {
      const c = card(), i = +el.dataset.index;
      c.bag.splice(i, 1);
      c.worn = Object.fromEntries(Object.entries(c.worn).filter(([, v]) => v !== i).map(([k, v]) => [k, v > i ? v - 1 : v]));
      ui.openItem = null; touch(c); render();
    },
    roll() { const c = card(), item = V.rollRandom(); c.bag.push(item); save(); ui.openItem = c.bag.length - 1; say(`Found ${V.evaluate(item).title} (${V.evaluate(item).rarity.name}).`); render(); },
    "roll-lunar"() {
      const c = card(), g = V.Book.gear, slot = g.slots[Math.floor(Math.random() * g.slots.length)];
      const item = V.roll(slot, slot.types[Math.floor(Math.random() * slot.types.length)], V.Book.rarityById.lunar);
      c.bag.push(item); save(); ui.openItem = c.bag.length - 1; say(`Found ${V.evaluate(item).title} (Lunar).`); render();
    },
    spell: (el) => { ui.spellId = el.dataset.id; ui.spellFromCard = el.dataset.from === "1"; ui.view = "info"; render(true); },
    "close-spell": () => { ui.spellId = null; if (ui.spellFromCard && card()) { ui.view = "detail"; } render(true); },
    info: (el) => { ui.infoId = el.dataset.id; ui.spellId = null; render(); },
    "dialog-yes": () => { const d = ui.dialog; ui.dialog = null; renderDialog(); d?.onYes(); },
    "dialog-no": () => { ui.dialog = null; renderDialog(); },
  };

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const fn = actions[el.dataset.act];
    if (!fn) return;
    e.preventDefault();
    e.stopPropagation();
    fn(el);
  });
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest?.('[role="button"][data-act]');
    if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); actions[el.dataset.act]?.(el); }
  });
  document.addEventListener("input", (e) => { if (e.target.id === "draftName") ui.draftName = e.target.value; });
  $dialog.addEventListener("close", () => { if (ui.dialog) { ui.dialog = null; $dialog.innerHTML = ""; } });

  // Uploaded portraits are shrunk to 512px and kept in this browser.
  document.addEventListener("change", (e) => {
    if (e.target.id !== "upload" || !e.target.files?.[0]) return;
    const file = e.target.files[0];
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 512 / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      const id = "up:" + Date.now().toString(36);
      uploads.push({ id, url: cv.toDataURL("image/jpeg", 0.86) });
      URL.revokeObjectURL(img.src);
      if (!store.set(UPLOADS, uploads)) { uploads.pop(); say("That image is too big to keep in this browser."); render(); return; }
      const c = card(); c.portrait = id; save(); render();
    };
    img.onerror = () => { say("That file is not an image this browser can read."); render(); };
    img.src = URL.createObjectURL(file);
  });

  // ---------- Star sky backdrop (StarSky.cs: drifting stars and faint clouds) ----------
  function sky() {
    const cv = document.getElementById("sky"), ctx = cv.getContext("2d");
    const CW = 140, CH = 120, BAND = 420, DRIFT = 14;
    const cells = new Map(), bands = new Map();
    const seedBase = Math.floor(Math.random() * 1e9);
    const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const hash = (...a) => a.reduce((h, x) => ((h ^ (typeof x === "number" ? x : [...x].reduce((q, ch) => q * 31 + ch.charCodeAt(0), 7))) * 16777619) >>> 0, seedBase);
    const ICE = "202,232,255", WHITE = "248,247,255", PEACH = "255,210,161", AMBER = "255,204,111", CREAM = "255,244,234", HONEY = "255,236,156";
    function cell(col, row) {
      const k = col + ":" + row;
      if (cells.has(k)) return cells.get(k);
      const r = rng(hash(col, row)), f = (lo, hi) => lo + r() * (hi - lo), list = [];
      for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) {
        const x = f(4, CW - 4), y = f(4, CH - 4), rad = f(0.4, 0.55);
        list.push(["halo", x, y, f(3, 4.2), r() < 0.5 ? "155,176,255" : "183,166,255", 0.12], ["dot", x, y, rad, ICE, 1], ["spark", x, y, rad, r() < 0.5 ? ICE : WHITE, r() < 0.5 ? 1 : 0.75]);
      }
      for (let i = 0, n = 9 + Math.floor(r() * 5); i < n; i++) list.push(["dot", f(0, CW), f(0, CH), f(0.22, 0.48), WHITE, 0.75]);
      { const x = f(6, CW - 6), y = f(6, CH - 6); list.push(["halo", x, y, 3.2, PEACH, 0.12], ["dot", x, y, 0.48, PEACH, 1], ["spark", x, y, 0.45, AMBER, 1]); }
      for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) list.push(["dot", f(0, CW), f(0, CH), f(0.24, 0.36), r() < 0.5 ? PEACH : AMBER, 1]);
      if (r() < 0.5) { const cx = f(12, CW - 12), cy = f(12, CH - 12); list.push(["halo", cx, cy, 3.4, HONEY, 0.1]); for (let i = 0, n = 6 + Math.floor(r() * 5); i < n; i++) list.push(["dot", cx + f(-9, 9), cy + f(-7, 7), f(0.18, 0.4), r() < 0.33 ? HONEY : CREAM, 1]); }
      cells.set(k, list);
      return list;
    }
    const CLOUDS = [["88,64,150", 0.22], ["88,64,150", 0.18], ["120,48,72", 0.14], ["170,120,255", 0.09], ["255,70,150", 0.055], ["255,206,120", 0.035], ["202,232,255", 0.045]];
    function band(b) {
      if (bands.has(b)) return bands.get(b);
      const r = rng(hash(b, "clouds")), f = (lo, hi) => lo + r() * (hi - lo), n = r() < 0.7 ? 1 : 2, out = [];
      for (let i = 0; i < n; i++) out.push([f(0.05, 0.95), f(0, BAND), f(0.35, 0.6), CLOUDS[Math.floor(r() * CLOUDS.length)]]);
      bands.set(b, out);
      return out;
    }
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, dpr = 1, scale = 1.6; // stars are drawn a little larger than the game's, for a smaller screen
    // Size to the tallest the screen gets, so a phone's address bar hiding and showing on scroll doesn't
    // resize the canvas (resizing clears it). Only a width change or a taller view resizes it.
    function size() {
      const nw = innerWidth, nh = Math.max(innerHeight, document.documentElement.clientHeight);
      if (nw === w && nh <= h) return;
      const widthChanged = nw !== w;
      dpr = Math.min(2, devicePixelRatio || 1);
      h = widthChanged ? nh : Math.max(nh, h); // a rotation starts fresh; otherwise only grow
      w = nw;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.height = h + "px";
      if (still.matches) requestAnimationFrame(draw); // a still sky must be drawn again after a resize
    }
    const ro = new ResizeObserver(size); ro.observe(document.documentElement); size();
    function draw(now) {
      const drift = still.matches ? 0 : ((now / 1000) / DRIFT) * CH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#07060e"; ctx.fillRect(0, 0, w, h);
      const wu = w / scale;
      for (let b = Math.floor(drift / BAND) - 1; b <= Math.floor((drift + h / scale) / BAND) + 1; b++) {
        for (const [x, y, reach, [rgb, a]] of band(b)) {
          const cx = x * wu * scale, cy = (b * BAND + y - drift) * scale, rr = reach * wu * scale;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.fill();
        }
      }
      const cols = Math.ceil(w / (CW * scale));
      for (let row = Math.floor(drift / CH); row <= Math.floor((drift + h / scale) / CH); row++) {
        const y0 = (row * CH - drift) * scale;
        for (let col = 0; col < cols; col++) {
          const x0 = col * CW * scale;
          for (const [kind, x, y, r, rgb, a] of cell(col, row)) {
            const px = x0 + x * scale, py = y0 + y * scale;
            if (kind === "halo") { const g = ctx.createRadialGradient(px, py, 0, px, py, r * scale); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r * scale, 0, 7); ctx.fill(); }
            else if (kind === "dot") { ctx.fillStyle = `rgba(${rgb},${a})`; ctx.beginPath(); ctx.arc(px, py, Math.max(r * scale, 0.3), 0, 7); ctx.fill(); }
            else { const ri = r * 0.35 * scale, ro2 = r * 3.6 * scale; ctx.fillStyle = `rgba(${rgb},${a})`; ctx.beginPath(); for (let i = 0; i < 8; i++) { const ang = (i * Math.PI) / 4 - Math.PI / 2, rad = i % 2 ? ri : ro2; ctx.lineTo(px + Math.cos(ang) * rad, py + Math.sin(ang) * rad); } ctx.fill(); }
          }
        }
      }
      for (const k of cells.keys()) if (+k.split(":")[1] < Math.floor(drift / CH) - 1) cells.delete(k);
      if (!still.matches) requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
    still.addEventListener?.("change", () => requestAnimationFrame(draw));
  }

  // A small tile of bright stars for night-sky frames (master cards, unique gear).
  function starTile() {
    const cv = document.createElement("canvas"); cv.width = 160; cv.height = 140;
    const g = cv.getContext("2d");
    for (let i = 0; i < 34; i++) {
      const x = Math.random() * 160, y = Math.random() * 140, r = 0.3 + Math.random() * 0.8;
      g.fillStyle = ["rgba(248,247,255,.95)", "rgba(202,232,255,.95)", "rgba(255,210,161,.9)"][i % 3];
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      if (i % 7 === 0) { g.fillRect(x - 3, y - 0.25, 6, 0.5); g.fillRect(x - 0.25, y - 3, 0.5, 6); }
    }
    document.documentElement.style.setProperty("--stars", `url(${cv.toDataURL()})`);
  }
  starTile();

  // ---------- Start ----------
  (async () => {
    try {
      await V.load("data/");
      seed = await fetch("data/cards.json").then((r) => r.json());
    } catch (err) {
      $app.innerHTML = `<h1 class="h1">Luna Vale</h1><p class="msg">The book's data did not load (${esc(err.message)}). This page needs to be opened from a web server, such as GitHub Pages.</p>`;
      return;
    }
    const saved = store.get(KEY, null);
    cards = (Array.isArray(saved) ? saved : seed).map((d) => new V.Character(d));
    render(true);
  })();
  sky();
}
