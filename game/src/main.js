// TIDEBOUND — Deck of the Drowned Bell
// An original roguelike deckbuilder: sail a branching map of drowned rooms,
// fight turn-based card battles against tide-things that telegraph their
// intents, draft new cards and relics, and ring the bell beneath the sea.
// Canvas + WebAudio only. No libraries, no network requests.

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let scale = 1, ox = 0, oy = 0;
function resize() {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  scale = Math.min(canvas.width / W, canvas.height / H);
  ox = (canvas.width - W * scale) / 2;
  oy = (canvas.height - H * scale) / 2;
}
addEventListener('resize', resize); resize();

// ---------- seeded rng ----------
const params = new URLSearchParams(location.search);
let seed = parseInt(params.get('seed') || '0', 10) || (Date.now() % 2147483647);
function rng() { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; }
function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- audio ----------
let AC = null;
function audio() { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d = 0.12, type = 'sine', g = 0.05, slide = 0) {
  try {
    const ac = audio(), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.value = f;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), ac.currentTime + d);
    gn.gain.setValueAtTime(g, ac.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
    o.connect(gn).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
  } catch (e) { /* silent */ }
}
const sfx = {
  card: () => tone(620, 0.07, 'triangle', 0.04, 240),
  hit: () => tone(160, 0.14, 'sawtooth', 0.05, -90),
  block: () => tone(340, 0.1, 'square', 0.03),
  hurt: () => tone(110, 0.2, 'sawtooth', 0.06, -50),
  coin: () => { tone(990, 0.08, 'sine', 0.04); setTimeout(() => tone(1320, 0.12, 'sine', 0.04), 70); },
  bell: () => { tone(196, 1.4, 'sine', 0.09); tone(294, 1.1, 'sine', 0.05); tone(392, 0.8, 'sine', 0.03); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.05), i * 130)),
};

// ---------- cards ----------
const CARDS = {
  strike:   { name: 'Harpoon Strike', cost: 1, type: 'attack', icon: '⚔', color: '#e4572e', text: 'Deal 6 damage.', dmg: 6 },
  guard:    { name: 'Barnacle Guard', cost: 1, type: 'skill', icon: '🛡', color: '#2e86ab', text: 'Gain 5 Block.', block: 5 },
  lunge:    { name: 'Tidal Lunge', cost: 1, type: 'attack', icon: '🌊', color: '#e4572e', text: 'Deal 4 damage. Draw 1 card.', dmg: 4, draw: 1 },
  net:      { name: 'Weighted Net', cost: 1, type: 'skill', icon: '🕸', color: '#7fb069', text: 'Apply 2 Weak. Gain 4 Block.', weak: 2, block: 4 },
  brine:    { name: 'Brine Splash', cost: 0, type: 'skill', icon: '💧', color: '#7fb069', text: 'Apply 1 Vulnerable. Exhaust.', vuln: 1, exhaust: true },
  cleave:   { name: 'Anchor Cleave', cost: 2, type: 'attack', icon: '⚓', color: '#e4572e', text: 'Deal 9 damage to ALL enemies.', dmg: 9, all: true },
  shell:    { name: 'Tortoise Shell', cost: 2, type: 'skill', icon: '🐢', color: '#2e86ab', text: 'Gain 11 Block.', block: 11 },
  surge:    { name: 'Current Surge', cost: 0, type: 'skill', icon: '🌀', color: '#f2c14e', text: 'Gain 1 Energy. Exhaust.', energy: 1, exhaust: true },
  flurry:   { name: 'Gull Flurry', cost: 1, type: 'attack', icon: '🕊', color: '#e4572e', text: 'Deal 3 damage 3 times.', dmg: 3, hits: 3 },
  mend:     { name: 'Sailcloth Mend', cost: 1, type: 'skill', icon: '🩹', color: '#7fb069', text: 'Heal 4 HP. Exhaust.', heal: 4, exhaust: true },
  riptide:  { name: 'Riptide', cost: 2, type: 'attack', icon: '🌪', color: '#e4572e', text: 'Deal 13 damage. Apply 1 Weak.', dmg: 13, weak: 1 },
  fog:      { name: 'Sea Fog', cost: 1, type: 'power', icon: '🌫', color: '#9b5de5', text: 'Power: gain 2 Block each turn.', power: 'fog' },
  whet:     { name: 'Coral Whetstone', cost: 1, type: 'power', icon: '🪸', color: '#9b5de5', text: 'Power: your attacks deal +1 damage.', power: 'whet' },
  deepcall: { name: 'Call of the Deep', cost: 2, type: 'skill', icon: '🐙', color: '#f2c14e', text: 'Draw 3 cards. Gain 1 Energy.', draw: 3, energy: 1 },
  kraken:   { name: 'Kraken Grasp', cost: 3, type: 'attack', icon: '🦑', color: '#e4572e', text: 'Deal 22 damage. Apply 2 Vulnerable.', dmg: 22, vuln: 2 },
  aegis:    { name: 'Pearl Aegis', cost: 1, type: 'skill', icon: '🦪', color: '#2e86ab', text: 'Gain 7 Block. Draw 1 card.', block: 7, draw: 1 },
  bleed:    { name: 'Salt in Wounds', cost: 1, type: 'attack', icon: '🧂', color: '#e4572e', text: 'Deal 5 damage. If Vulnerable, deal 5 more.', dmg: 5, bonusVuln: 5 },
  bellcard: { name: 'Toll the Bell', cost: 2, type: 'attack', icon: '🔔', color: '#f2c14e', text: 'Deal 8 damage to ALL. Gain 6 Block.', dmg: 8, all: true, block: 6 },
};
const REWARD_POOL = ['lunge', 'net', 'brine', 'cleave', 'shell', 'surge', 'flurry', 'mend', 'riptide', 'fog', 'whet', 'deepcall', 'kraken', 'aegis', 'bleed', 'bellcard'];
const RELICS = [
  { id: 'compass', name: 'Brass Compass', icon: '🧭', text: 'Draw 1 extra card on turn 1.' },
  { id: 'lantern', name: 'Storm Lantern', icon: '🏮', text: '+1 Energy on turn 1.' },
  { id: 'heart', name: 'Whale Heart', icon: '🐋', text: '+12 Max HP, heal 12.' },
  { id: 'hook', name: 'Grappling Hook', icon: '🪝', text: 'First attack each combat deals +4.' },
  { id: 'pearl', name: 'Black Pearl', icon: '⚫', text: 'Gain 25 gold after each elite.' },
];

// ---------- enemies ----------
const FOES = {
  crab:    { name: 'Drowned Crab', icon: '🦀', hp: [24, 30], moves: [['attack', 7], ['block', 6], ['attack', 10]] },
  gull:    { name: 'Corpse Gull', icon: '🦤', hp: [18, 24], moves: [['attack', 5], ['attack', 5], ['buff', 2]] },
  jelly:   { name: 'Lantern Jelly', icon: '🪼', hp: [20, 26], moves: [['attack', 6], ['weak', 1], ['attack', 8]] },
  eel:     { name: 'Glass Eel', icon: '🐍', hp: [22, 28], moves: [['attack', 4], ['attack', 4], ['attack', 11]] },
  hermit:  { name: 'Hermit Brute', icon: '🐚', hp: [38, 46], moves: [['block', 10], ['attack', 12], ['attack', 8]] },
  siren:   { name: 'Siren of Silt', icon: '🧜', hp: [34, 42], moves: [['weak', 2], ['attack', 9], ['buff', 3]] },
  keeper:  { name: 'THE BELL-KEEPER', icon: '🔔', hp: [110, 110], moves: [['attack', 13], ['block', 14], ['attack', 9], ['buff', 3], ['attack', 17]] },
};

// ---------- run state ----------
let G = null;
function newRun() {
  G = {
    screen: 'title', hp: 72, maxHp: 72, gold: 99, floor: 0,
    deck: ['strike', 'strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'lunge', 'net', 'brine'],
    relics: [], map: buildMap(), node: null, combat: null, reward: null,
    msg: '', msgT: 0, floats: [], shake: 0, time: 0, kills: 0, cardsPlayed: 0,
  };
}
function buildMap() {
  const rows = 8, cols = 4, nodes = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      let type = 'fight';
      const roll = rng();
      if (r === 0) type = 'fight';
      else if (r === rows - 1) type = c === 1 ? 'boss' : 'fight';
      else if (roll < 0.14) type = 'elite';
      else if (roll < 0.30) type = 'rest';
      else if (roll < 0.42) type = 'shop';
      else if (roll < 0.54) type = 'event';
      row.push({ r, c, type, x: 340 + c * 200 + ri(-24, 24), y: 600 - r * 68, next: [], done: false });
    }
    nodes.push(row);
  }
  for (let r = 0; r < rows - 1; r++) for (const n of nodes[r]) {
    const targets = shuffle([n.c - 1, n.c, n.c + 1].filter(c => c >= 0 && c < cols)).slice(0, ri(1, 2));
    n.next = targets.map(c => nodes[r + 1][c]);
  }
  // guarantee boss reachable
  nodes[rows - 2].forEach(n => { if (!n.next.includes(nodes[rows - 1][1])) n.next.push(nodes[rows - 1][1]); });
  return nodes;
}
function reachable() {
  if (!G.node) return G.map[0];
  return G.node.next;
}

// ---------- combat ----------
function startCombat(kind) {
  const pool = kind === 'boss' ? ['keeper'] : kind === 'elite' ? [pick(['hermit', 'siren']), pick(['crab', 'jelly'])] :
    shuffle(['crab', 'gull', 'jelly', 'eel']).slice(0, G.floor < 2 ? ri(1, 2) : ri(2, 3));
  const foes = pool.map(id => {
    const f = FOES[id];
    return { id, name: f.name, icon: f.icon, hp: ri(f.hp[0], f.hp[1]) + G.floor * 2, maxHp: 0, block: 0, weak: 0, vuln: 0, str: 0, moveIdx: ri(0, f.moves.length - 1), flash: 0 };
  });
  foes.forEach(f => f.maxHp = f.hp);
  G.combat = {
    foes, kind, turn: 0, energy: 3, maxEnergy: 3, block: 0, weak: 0, powers: [],
    draw: shuffle([...G.deck]), hand: [], discard: [], exhaust: [], selected: -1, firstAttack: true, over: false,
  };
  G.screen = 'combat';
  startTurn(true);
}
function drawCards(n) {
  const c = G.combat;
  for (let i = 0; i < n; i++) {
    if (!c.draw.length) { c.draw = shuffle(c.discard); c.discard = []; }
    if (!c.draw.length || c.hand.length >= 10) break;
    c.hand.push(c.draw.pop());
  }
}
function startTurn(first = false) {
  const c = G.combat;
  c.turn++; c.block = 0; c.energy = c.maxEnergy; c.selected = -1;
  if (c.powers.includes('fog')) c.block += 2;
  if (first && G.relics.includes('lantern')) c.energy += 1;
  drawCards(5 + (first && G.relics.includes('compass') ? 1 : 0));
  c.foes.forEach(f => { f.block = 0; });
}
function intent(f) {
  const m = FOES[f.id].moves[f.moveIdx % FOES[f.id].moves.length];
  if (m[0] === 'attack') return { icon: '⚔', label: String(Math.max(1, Math.floor((m[1] + f.str) * (f.weak > 0 ? 0.75 : 1)))) };
  if (m[0] === 'block') return { icon: '🛡', label: String(m[1]) };
  if (m[0] === 'buff') return { icon: '⬆', label: '+' + m[1] + ' Str' };
  return { icon: '💀', label: 'Weak ' + m[1] };
}
function floatText(x, y, text, color = '#fff') { G.floats.push({ x, y, text, color, t: 0 }); }
function damageFoe(f, base, x, y) {
  const c = G.combat;
  let dmg = base + (c.powers.includes('whet') ? 1 : 0);
  if (c.firstAttack && G.relics.includes('hook')) { dmg += 4; }
  c.firstAttack = false;
  if (f.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(f.block, dmg); f.block -= blocked; dmg -= blocked;
  f.hp -= dmg; f.flash = 1;
  floatText(x, y - 90, dmg > 0 ? '-' + dmg : 'Blocked', dmg > 0 ? '#ffd166' : '#9ad1ff');
  sfx.hit();
}
function playCard(i, targetIdx) {
  const c = G.combat, id = c.hand[i], card = CARDS[id];
  if (!card || c.energy < card.cost || c.over) return;
  const needsTarget = card.dmg && !card.all;
  if (needsTarget && (targetIdx == null || !c.foes[targetIdx] || c.foes[targetIdx].hp <= 0)) { c.selected = i; return; }
  c.energy -= card.cost; c.hand.splice(i, 1); c.selected = -1; G.cardsPlayed++;
  sfx.card();
  const fx = 880, fy = 300;
  if (card.block) { c.block += card.block; floatText(300, 250, '+' + card.block + ' Block', '#9ad1ff'); sfx.block(); }
  if (card.energy) c.energy += card.energy;
  if (card.heal) { G.hp = Math.min(G.maxHp, G.hp + card.heal); floatText(300, 220, '+' + card.heal + ' HP', '#8affa1'); }
  if (card.power) { c.powers.push(card.power); floatText(300, 200, card.name + '!', '#d0a2ff'); }
  if (card.dmg) {
    const targets = card.all ? c.foes.filter(f => f.hp > 0) : [c.foes[targetIdx]];
    for (const f of targets) {
      const idx = c.foes.indexOf(f), pos = foePos(idx, c.foes.length);
      for (let h = 0; h < (card.hits || 1); h++) damageFoe(f, card.dmg, pos.x, pos.y);
      if (card.bonusVuln && f.vuln > 0) damageFoe(f, card.bonusVuln, pos.x, pos.y);
      if (card.weak) f.weak += card.weak;
      if (card.vuln) f.vuln += card.vuln;
    }
    G.shake = 6;
  } else {
    if (card.weak) c.foes.filter(f => f.hp > 0).forEach(f => f.weak += card.weak);
    if (card.vuln) c.foes.filter(f => f.hp > 0).forEach(f => f.vuln += card.vuln);
  }
  if (card.draw) drawCards(card.draw);
  (card.exhaust || card.power ? c.exhaust : c.discard).push(id);
  checkCombatEnd();
}
function endTurn() {
  const c = G.combat;
  if (c.over) return;
  c.discard.push(...c.hand); c.hand = []; c.selected = -1;
  for (const f of c.foes) {
    if (f.hp <= 0) continue;
    const m = FOES[f.id].moves[f.moveIdx % FOES[f.id].moves.length];
    f.moveIdx++;
    if (m[0] === 'attack') {
      let dmg = Math.floor((m[1] + f.str) * (f.weak > 0 ? 0.75 : 1));
      const blocked = Math.min(c.block, dmg); c.block -= blocked; dmg -= blocked;
      G.hp -= dmg; G.shake = dmg > 0 ? 9 : 2;
      floatText(300, 250, dmg > 0 ? '-' + dmg : 'Blocked', dmg > 0 ? '#ff6b6b' : '#9ad1ff');
      if (dmg > 0) sfx.hurt(); else sfx.block();
    } else if (m[0] === 'block') { f.block += m[1]; }
    else if (m[0] === 'buff') { f.str += m[1]; floatText(880, 200, f.name + ' +' + m[1] + ' Str', '#ffb3c1'); }
    else if (m[0] === 'weak') { c.weak += m[1]; floatText(300, 220, 'Weak ' + m[1], '#c3fae8'); }
    if (f.weak > 0) f.weak--;
    if (f.vuln > 0) f.vuln--;
    if (G.hp <= 0) { G.hp = 0; G.screen = 'dead'; return; }
  }
  startTurn();
}
function checkCombatEnd() {
  const c = G.combat;
  if (c.foes.every(f => f.hp <= 0)) {
    c.over = true; G.kills += c.foes.length;
    const gold = c.kind === 'boss' ? 0 : ri(12, 22) + (c.kind === 'elite' ? 25 : 0) + (c.kind === 'elite' && G.relics.includes('pearl') ? 25 : 0);
    G.gold += gold;
    if (c.kind === 'boss') { G.screen = 'victory'; sfx.bell(); setTimeout(() => sfx.win(), 600); return; }
    const choices = shuffle([...REWARD_POOL]).slice(0, 3);
    G.reward = { choices, gold, relic: c.kind === 'elite' ? pick(RELICS.filter(r => !G.relics.includes(r.id))) : null };
    G.screen = 'reward'; sfx.coin();
  }
}
function foePos(i, n) { return { x: 700 + i * 210 - (n - 1) * 60, y: 320 }; }

// ---------- rooms ----------
function enterNode(node) {
  G.node = node; node.done = true; G.floor = node.r + 1;
  if (node.type === 'fight') startCombat('fight');
  else if (node.type === 'elite') startCombat('elite');
  else if (node.type === 'boss') startCombat('boss');
  else G.screen = node.type; // rest / shop / event
}

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(s, x, y, size = 20, color = '#eaf6ff', align = 'center', bold = false) {
  ctx.fillStyle = color; ctx.font = `${bold ? '700 ' : ''}${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function bg(deep = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, deep ? '#020a12' : '#06283d'); g.addColorStop(0.6, '#0a3d57'); g.addColorStop(1, '#04121c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // light rays + bubbles + seaweed silhouettes
  ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = '#bfefff';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); const x = 150 + i * 260 + Math.sin(G.time * 0.3 + i) * 30; ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0); ctx.lineTo(x + 230, H); ctx.lineTo(x + 60, H); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = 'rgba(190,235,255,0.5)';
  for (let i = 0; i < 40; i++) {
    const bx = (i * 173) % W, by = H - ((i * 97 + G.time * (14 + i % 5 * 6)) % (H + 40));
    ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(2,20,28,0.85)';
  for (let i = 0; i < 14; i++) {
    const x = i * 98 + 20, sway = Math.sin(G.time * 0.8 + i) * 14, hgt = 90 + (i * 37) % 130;
    ctx.beginPath(); ctx.moveTo(x - 9, H); ctx.quadraticCurveTo(x + sway, H - hgt * 0.6, x + sway * 1.6, H - hgt);
    ctx.quadraticCurveTo(x + sway + 12, H - hgt * 0.6, x + 9, H); ctx.fill();
  }
}
function topBar() {
  ctx.fillStyle = 'rgba(2,16,26,0.82)'; ctx.fillRect(0, 0, W, 52);
  text('❤ ' + G.hp + '/' + G.maxHp, 90, 27, 21, '#ff8fa3', 'left', true);
  text('🪙 ' + G.gold, 250, 27, 21, '#ffd166', 'left', true);
  text('Floor ' + Math.max(1, G.floor) + ' / 8', 400, 27, 19, '#bfefff', 'left');
  text('🂠 Deck ' + G.deck.length, 560, 27, 19, '#bfefff', 'left');
  G.relics.forEach((id, i) => { const r = RELICS.find(x => x.id === id); if (r) text(r.icon, 760 + i * 44, 27, 26); });
  text('TIDEBOUND', 1210, 27, 20, '#7fd4f7', 'right', true);
}
function drawCard(id, x, y, w, h, opts = {}) {
  const card = CARDS[id];
  ctx.save();
  if (opts.angle) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate(opts.angle); ctx.translate(-w / 2, -h / 2); x = 0; y = 0; }
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = opts.lift ? 22 : 10; ctx.shadowOffsetY = opts.lift ? 12 : 5;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#fdf6e3'); g.addColorStop(1, '#e8d9b0');
  rr(x, y, w, h, 14); ctx.fillStyle = opts.dim ? '#b8ab8a' : g; ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = opts.selected ? 5 : 3; ctx.strokeStyle = opts.selected ? '#ffd166' : card.color; ctx.stroke();
  rr(x + 7, y + 7, w - 14, h * 0.42, 10); ctx.fillStyle = card.color + '33'; ctx.fill();
  text(card.icon, x + w / 2, y + h * 0.28, h * 0.3);
  // cost orb
  ctx.beginPath(); ctx.arc(x + 22, y + 22, 17, 0, 7); ctx.fillStyle = '#0a3d57'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#ffd166'; ctx.stroke();
  text(String(card.cost), x + 22, y + 23, 20, '#ffd166', 'center', true);
  text(card.name, x + w / 2, y + h * 0.56, Math.min(19, w / 8.2), '#22303c', 'center', true);
  text(card.type.toUpperCase(), x + w / 2, y + h * 0.665, 11, card.color, 'center', true);
  // wrapped rules text
  ctx.fillStyle = '#33424f'; ctx.font = '15px Georgia, serif'; ctx.textAlign = 'center';
  const words = card.text.split(' '); let line = '', ly = y + h * 0.78;
  for (const wd of words) { if ((line + ' ' + wd).length > 17) { ctx.fillText(line, x + w / 2, ly); ly += 19; line = wd; } else line = line ? line + ' ' + wd : wd; }
  if (line) ctx.fillText(line, x + w / 2, ly);
  ctx.restore();
}
function bar(x, y, w, frac, color) {
  rr(x - w / 2, y, w, 16, 8); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  if (frac > 0) { rr(x - w / 2, y, Math.max(16, w * Math.min(1, frac)), 16, 8); ctx.fillStyle = color; ctx.fill(); }
}
function button(x, y, w, h, label, color = '#0e5a7d') {
  rr(x, y, w, h, 14); ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#7fd4f7'; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, 22, '#eaf6ff', 'center', true);
  return { x, y, w, h };
}

// ---------- screens ----------
let hits = [];
function drawTitle() {
  bg();
  text('🔔', W / 2, 150 + Math.sin(G.time * 1.4) * 8, 92);
  text('TIDEBOUND', W / 2, 268, 92, '#eaf6ff', 'center', true);
  text('Deck of the Drowned Bell', W / 2, 332, 34, '#ffd166');
  text('Sail the sunken map. Draft your deck. Ring the bell beneath the sea.', W / 2, 388, 21, '#bfefff');
  const demo = ['kraken', 'bellcard', 'aegis'];
  demo.forEach((id, i) => drawCard(id, W / 2 - 270 + i * 190, 428, 160, 228, { angle: (i - 1) * 0.06 }));
  hits.push({ ...button(W / 2 - 150, 668 - 52, 300, 56, '⚓  BEGIN THE RUN'), fn: () => { G.screen = 'map'; sfx.bell(); } });
}
function drawMap() {
  bg(1); topBar();
  text('THE SUNKEN CHART — choose your next room', W / 2, 82, 26, '#eaf6ff', 'center', true);
  const icons = { fight: '⚔', elite: '💀', rest: '🔥', shop: '🪙', event: '❓', boss: '🔔' };
  ctx.strokeStyle = 'rgba(127,212,247,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([7, 8]);
  for (const row of G.map) for (const n of row) for (const m of n.next) {
    ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(m.x, m.y); ctx.stroke();
  }
  ctx.setLineDash([]);
  const can = reachable();
  for (const row of G.map) for (const n of row) {
    const active = can.includes(n);
    const pulse = active ? Math.sin(G.time * 4) * 4 : 0;
    ctx.beginPath(); ctx.arc(n.x, n.y, (n.type === 'boss' ? 34 : 27) + pulse, 0, 7);
    ctx.fillStyle = n.done ? '#14532d' : active ? '#0e5a7d' : 'rgba(10,40,60,0.85)'; ctx.fill();
    ctx.lineWidth = active ? 4 : 2; ctx.strokeStyle = n.type === 'boss' ? '#ffd166' : active ? '#ffd166' : '#3d7ea6'; ctx.stroke();
    text(icons[n.type], n.x, n.y + 1, n.type === 'boss' ? 34 : 26);
    if (active) hits.push({ x: n.x - 34, y: n.y - 34, w: 68, h: 68, fn: () => enterNode(n) });
  }
  text('⚔ battle   💀 elite (relic)   🔥 rest   🪙 shop   ❓ mystery   🔔 the Bell-Keeper', W / 2, 692, 18, '#9ad1ff');
}
function drawCombat() {
  bg(); topBar();
  const c = G.combat;
  text(c.kind === 'boss' ? '🔔 THE BELL-KEEPER 🔔' : c.kind === 'elite' ? '💀 ELITE BATTLE' : '⚔ BATTLE — Floor ' + G.floor, W / 2, 82, 26, '#ffd166', 'center', true);
  // hero
  const bob = Math.sin(G.time * 2.2) * 5;
  text('🧜‍♀️', 300, 300 + bob, 118);
  text('You, the Tidebound', 300, 392, 19, '#eaf6ff', 'center', true);
  bar(300, 410, 190, G.hp / G.maxHp, '#e4572e');
  text(G.hp + ' / ' + G.maxHp, 300, 418, 15, '#fff', 'center', true);
  if (c.block > 0) text('🛡 ' + c.block, 300, 452, 24, '#9ad1ff', 'center', true);
  if (c.weak > 0) text('Weak ' + c.weak, 300, 482, 17, '#c3fae8');
  c.powers.forEach((p, i) => text(p === 'fog' ? '🌫 Sea Fog' : '🪸 Whetstone', 300, 508 + i * 24, 16, '#d0a2ff'));
  // foes
  c.foes.forEach((f, i) => {
    const p = foePos(i, c.foes.length);
    if (f.hp <= 0) { text('💀', p.x, p.y, 60); return; }
    const fb = Math.sin(G.time * 2.6 + i * 2) * 6;
    if (f.flash > 0) { ctx.save(); ctx.globalAlpha = f.flash * 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y + fb, 74, 0, 7); ctx.fill(); ctx.restore(); f.flash -= 0.06; }
    text(f.icon, p.x, p.y + fb, f.id === 'keeper' ? 150 : 104);
    const it = intent(f);
    rr(p.x - 62, p.y - 128 + fb, 124, 38, 19); ctx.fillStyle = 'rgba(60,10,10,0.85)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#ff8fa3'; ctx.stroke();
    text(it.icon + ' ' + it.label, p.x, p.y - 108 + fb, 21, '#ffd6dd', 'center', true);
    text(f.name, p.x, p.y + 82, 18, '#eaf6ff', 'center', true);
    bar(p.x, p.y + 96, 180, f.hp / f.maxHp, '#c9184a');
    text(f.hp + ' / ' + f.maxHp, p.x, p.y + 104, 15, '#fff', 'center', true);
    const tags = [];
    if (f.block > 0) tags.push('🛡' + f.block);
    if (f.str > 0) tags.push('⬆Str ' + f.str);
    if (f.weak > 0) tags.push('Weak ' + f.weak);
    if (f.vuln > 0) tags.push('Vuln ' + f.vuln);
    if (tags.length) text(tags.join('   '), p.x, p.y + 132, 16, '#ffd166');
    if (c.selected >= 0) hits.push({ x: p.x - 90, y: p.y - 110, w: 180, h: 230, fn: () => playCard(c.selected, i) });
  });
  if (c.selected >= 0) text('Choose a target…', W / 2, 128, 22, '#ffd166', 'center', true);
  // energy + piles
  ctx.beginPath(); ctx.arc(96, 596, 42, 0, 7); ctx.fillStyle = '#0a3d57'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffd166'; ctx.stroke();
  text(c.energy + '/' + c.maxEnergy, 96, 590, 27, '#ffd166', 'center', true);
  text('ENERGY', 96, 618, 13, '#bfefff', 'center', true);
  text('🂠 Draw ' + c.draw.length, 96, 668, 17, '#bfefff');
  text('🗑 Discard ' + c.discard.length, 1184, 668, 17, '#bfefff');
  text('Turn ' + c.turn, 1184, 596, 19, '#bfefff');
  // hand
  const n = c.hand.length, cw = 148, ch = 212, spread = Math.min(132, 760 / Math.max(1, n));
  const startX = W / 2 - ((n - 1) * spread) / 2 - cw / 2;
  c.hand.forEach((id, i) => {
    const x = startX + i * spread, y = 472 + Math.abs(i - (n - 1) / 2) * 9 - (c.selected === i ? 44 : 0);
    const afford = CARDS[id].cost <= c.energy;
    drawCard(id, x, y, cw, ch, { angle: (i - (n - 1) / 2) * 0.045, dim: !afford, selected: c.selected === i, lift: c.selected === i });
    hits.push({ x, y, w: cw, h: ch, fn: () => { if (afford) playCard(i, null); else { G.msg = 'Not enough energy!'; G.msgT = 1.4; } } });
  });
  hits.push({ ...button(1052, 452, 188, 54, 'END TURN ▶', '#7a2e0e'), fn: endTurn });
}
function drawReward() {
  bg(); topBar();
  const r = G.reward;
  text('🏆 VICTORY!', W / 2, 120, 54, '#ffd166', 'center', true);
  text('Spoils: +' + r.gold + ' gold' + (r.relic ? '   •   Relic found: ' + r.relic.icon + ' ' + r.relic.name + ' — ' + r.relic.text : ''), W / 2, 178, 21, '#eaf6ff');
  text('Choose a card for your deck:', W / 2, 228, 24, '#bfefff', 'center', true);
  r.choices.forEach((id, i) => {
    const x = W / 2 - 330 + i * 230;
    drawCard(id, x, 268, 200, 286, { lift: true });
    hits.push({ x, y: 268, w: 200, h: 286, fn: () => {
      G.deck.push(id);
      if (r.relic) { G.relics.push(r.relic.id); if (r.relic.id === 'heart') { G.maxHp += 12; G.hp += 12; } }
      sfx.coin(); G.screen = 'map';
    } });
  });
  hits.push({ ...button(W / 2 - 110, 592, 220, 52, 'Skip card'), fn: () => {
    if (r.relic) { G.relics.push(r.relic.id); if (r.relic.id === 'heart') { G.maxHp += 12; G.hp += 12; } }
    G.screen = 'map';
  } });
}
function drawRest() {
  bg(); topBar();
  text('🔥', W / 2, 190, 90);
  text('A Dry Hollow', W / 2, 280, 44, '#eaf6ff', 'center', true);
  text('For once, the tide cannot reach you. Rest, or hone your deck.', W / 2, 332, 21, '#bfefff');
  hits.push({ ...button(W / 2 - 330, 420, 300, 64, '😴 Rest — heal 22'), fn: () => { G.hp = Math.min(G.maxHp, G.hp + 22); sfx.coin(); G.screen = 'map'; } });
  hits.push({ ...button(W / 2 + 30, 420, 300, 64, '🗑 Thin deck — remove a Strike'), fn: () => {
    const i = G.deck.indexOf('strike'); if (i >= 0) G.deck.splice(i, 1); sfx.card(); G.screen = 'map';
  } });
}
function drawShop() {
  bg(); topBar();
  text('🪙', W / 2, 140, 76);
  text('The Wreck-Merchant', W / 2, 222, 42, '#eaf6ff', 'center', true);
  text('"Coin for cards, sailor. The sea provides."', W / 2, 268, 20, '#bfefff');
  if (!G.shop) G.shop = shuffle([...REWARD_POOL]).slice(0, 3).map(id => ({ id, price: ri(38, 68), sold: false }));
  G.shop.forEach((s, i) => {
    const x = W / 2 - 330 + i * 230;
    drawCard(s.id, x, 306, 200, 286, { dim: s.sold || G.gold < s.price });
    text(s.sold ? 'SOLD' : '🪙 ' + s.price, x + 100, 626, 24, s.sold ? '#888' : '#ffd166', 'center', true);
    if (!s.sold) hits.push({ x, y: 306, w: 200, h: 320, fn: () => {
      if (G.gold >= s.price) { G.gold -= s.price; G.deck.push(s.id); s.sold = true; sfx.coin(); }
      else { G.msg = 'Not enough gold!'; G.msgT = 1.4; }
    } });
  });
  hits.push({ ...button(W / 2 - 110, 656, 220, 50, 'Leave ▶'), fn: () => { G.shop = null; G.screen = 'map'; } });
}
function drawEvent() {
  bg(); topBar();
  text('❓', W / 2, 180, 84);
  text('A Singing Wreck', W / 2, 272, 42, '#eaf6ff', 'center', true);
  text('Something glitters in the hull — and something breathes beside it.', W / 2, 324, 21, '#bfefff');
  hits.push({ ...button(W / 2 - 360, 420, 330, 64, '🤿 Dive in — gain 45 gold, lose 8 HP'), fn: () => {
    G.gold += 45; G.hp = Math.max(1, G.hp - 8); sfx.coin(); G.screen = 'map';
  } });
  hits.push({ ...button(W / 2 + 30, 420, 330, 64, '🙏 Pray — heal 12 HP'), fn: () => {
    G.hp = Math.min(G.maxHp, G.hp + 12); sfx.bell(); G.screen = 'map';
  } });
}
function drawEnd(win) {
  bg(win ? 0 : 1);
  text(win ? '🔔' : '💀', W / 2, 180, 100);
  text(win ? 'THE BELL RINGS!' : 'THE TIDE TAKES YOU', W / 2, 292, 60, win ? '#ffd166' : '#ff8fa3', 'center', true);
  text(win ? 'Dawn breaks over a quiet sea. The drowned are free — and so are you.'
           : 'Your deck drifts down to join the others. The bell waits for another sailor.', W / 2, 352, 22, '#bfefff');
  text('Floors reached: ' + G.floor + '   •   Foes sunk: ' + G.kills + '   •   Cards played: ' + G.cardsPlayed + '   •   Deck: ' + G.deck.length + ' cards   •   Gold: ' + G.gold, W / 2, 420, 21, '#eaf6ff');
  hits.push({ ...button(W / 2 - 160, 500, 320, 60, '⚓  SAIL AGAIN'), fn: () => { const s = G.screen; newRun(); G.screen = 'map'; } });
}

// ---------- staging for screenshots ----------
function stage(shot) {
  newRun();
  if (shot === 'title') { G.screen = 'title'; }
  else if (shot === 'map') { G.screen = 'map'; G.node = G.map[2][1]; G.node.done = true; G.floor = 3; G.relics = ['compass', 'lantern']; G.deck.push('cleave', 'aegis'); }
  else if (shot === 'combat') {
    G.floor = 4; G.relics = ['compass', 'hook']; G.hp = 54;
    startCombat('elite');
    const c = G.combat;
    c.hand = ['kraken', 'aegis', 'flurry', 'net', 'surge'];
    c.energy = 3; c.block = 7; c.turn = 3;
    c.foes[0].hp = Math.floor(c.foes[0].maxHp * 0.62); c.foes[0].vuln = 2;
    if (c.foes[1]) { c.foes[1].block = 6; c.foes[1].weak = 1; }
    c.powers = ['fog'];
  }
  else if (shot === 'reward') {
    G.floor = 5; G.relics = ['lantern']; G.hp = 61;
    G.reward = { choices: ['bellcard', 'deepcall', 'riptide'], gold: 34, relic: RELICS[3] };
    G.screen = 'reward';
  }
  else G.screen = 'title';
}

// ---------- main loop / input ----------
newRun();
const shot = params.get('shot');
if (shot) stage(shot);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  G.time += dt;
  if (G.msgT > 0) G.msgT -= dt;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#04121c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const shx = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
  const shy = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
  if (G.shake > 0) G.shake *= 0.85;
  ctx.setTransform(scale, 0, 0, scale, ox + shx * scale, oy + shy * scale);
  hits = [];
  ({ title: drawTitle, map: drawMap, combat: drawCombat, reward: drawReward, rest: drawRest, shop: drawShop, event: drawEvent,
     victory: () => drawEnd(true), dead: () => drawEnd(false) })[G.screen]();
  // floating combat text
  G.floats = G.floats.filter(f => f.t < 1.15);
  for (const f of G.floats) { f.t += dt; text(f.text, f.x, f.y - f.t * 56, 26, f.color, 'center', true); }
  if (G.msgT > 0) { rr(W / 2 - 190, 140, 380, 48, 24); ctx.fillStyle = 'rgba(80,10,10,0.9)'; ctx.fill(); text(G.msg, W / 2, 165, 21, '#ffd6dd', 'center', true); }
  statusEl.textContent = 'TIDEBOUND — ' + G.screen + ', HP ' + G.hp + '/' + G.maxHp + ', floor ' + G.floor;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

canvas.addEventListener('pointerdown', e => {
  audio();
  const x = (e.clientX * devicePixelRatio - ox) / scale;
  const y = (e.clientY * devicePixelRatio - oy) / scale;
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { h.fn(); return; }
  }
  if (G.screen === 'combat' && G.combat) G.combat.selected = -1;
});
addEventListener('keydown', e => {
  if (G.screen === 'title' && (e.key === 'Enter' || e.key === ' ')) { G.screen = 'map'; return; }
  if (G.screen !== 'combat' || !G.combat) return;
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= G.combat.hand.length) playCard(n - 1, null);
  if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') endTurn();
});
