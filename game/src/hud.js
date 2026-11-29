// hud.js — toolbar + HUD + title screen + challenge cards (DOM).
// One job: the interface. It calls back into ctx and never touches physics.
import { CHALLENGES } from './challenges.js';
import { PARTS as CATALOG, TOOLBAR_ORDER } from './parts.js';

export function createHud(ctx) {
  const root = document.getElementById('hud');
  root.innerHTML = `
    <div id="topbar">
      <div id="brand">CRASH<span>WORKS</span></div>
      <div id="chip">FREE BUILD</div>
      <div id="parts-counter">Parts 0 / 99</div>
      <div id="mode-pill">BUILD</div>
    </div>
    <div id="cards"></div>
    <div id="meter" class="hidden"><div id="meter-label">CROWN HEIGHT</div><div id="meter-track"><div id="meter-fill"></div></div><div id="meter-value">100%</div></div>
    <div id="hero-title" class="hidden"><div class="hero-name">CRASH<span>WORKS</span></div><div class="hero-sub">BUILD IT · WRECK IT · LAUNCH IT</div></div>
    <div id="toolbar"></div>
    <div id="playbar">
      <button id="btn-play" class="big">▶ PLAY</button>
      <button id="btn-ball" title="Wrecking ball (PLAY tool)">🏀 BALL</button>
      <button id="btn-roll" class="hidden" title="Roll the cart (bridge)">ROLL →</button>
      <button id="btn-swing" class="hidden" title="Swing the ball (cargo)">SWING</button>
      <button id="btn-slow" title="Slow motion">½× SLOW-MO</button>
      <button id="btn-reset" title="Rebuild the exact build">↺ RESET</button>
    </div>
    <div id="banner" class="hidden"><div id="banner-title"></div><div id="banner-sub"></div><div id="banner-stars"></div></div>
    <div id="flash"></div>
    <div id="hint">Click a part, click the yard to place · R rotate · right-drag orbit · wheel zoom</div>
    <div id="title-screen">
      <div class="title-inner">
        <h1>CRASH<span>WORKS</span></h1>
        <p class="tag">Build it. Wreck it. Launch it. A 3D physics construction lab.</p>
        <div id="title-cards"></div>
        <p class="how">BUILD mode: place parts, weld them, then hit PLAY and watch physics decide.
        Wrecking ball, rockets, balloons, springs — if it stands, it was a good build.</p>
        <button id="btn-free" class="big">🛠 FREE BUILD</button>
      </div>
    </div>`;

  const toolbar = document.getElementById('toolbar');
  const toolBtns = {};
  for (const type of TOOLBAR_ORDER) {
    const d = CATALOG[type];
    const b = document.createElement('button');
    b.className = 'part-btn';
    b.dataset.type = type;
    b.title = d.tip;
    b.innerHTML = `<span class="p-key">${d.key}</span><span class="p-name">${d.label}</span><span class="p-tip">${d.tip}</span>`;
    b.addEventListener('click', () => ctx.tools.selectPart(type));
    toolbar.appendChild(b);
    toolBtns[type] = b;
  }
  const toolsRow = document.createElement('div');
  toolsRow.className = 'tools-row';
  toolsRow.innerHTML = `
    <button id="tool-weld" class="tool-btn" title="Weld: click two parts to join them rigidly">🔩 WELD <span class="p-key">W</span></button>
    <button id="tool-delete" class="tool-btn" title="Delete: click a part to remove it">🗑 DELETE <span class="p-key">X</span></button>`;
  toolbar.appendChild(toolsRow);
  toolBtns.weld = document.getElementById('tool-weld');
  toolBtns.delete = document.getElementById('tool-delete');
  toolBtns.weld.addEventListener('click', () => ctx.tools.selectTool('weld'));
  toolBtns.delete.addEventListener('click', () => ctx.tools.selectTool('delete'));

  // Challenge cards (top + title screen share the same builder).
  function cardHtml(name) {
    const c = CHALLENGES[name];
    const blurb = {
      free: 'Open yard. Anything goes.',
      crown: 'Knock the golden crown off its tower.',
      bridge: 'Span the chasm. Roll the cart home.',
      cargo: 'Cage the egg. Survive one swing.',
    }[name];
    return `<button class="card" data-ch="${name}"><b>${c.name}</b><span>${blurb}</span><em>budget ${c.budget} parts</em></button>`;
  }
  const cardsEl = document.getElementById('cards');
  cardsEl.innerHTML = ['free', 'crown', 'bridge', 'cargo'].map(cardHtml).join('');
  const titleCards = document.getElementById('title-cards');
  titleCards.innerHTML = ['crown', 'bridge', 'cargo'].map(cardHtml).join('');
  for (const el of document.querySelectorAll('.card')) {
    el.addEventListener('click', () => ctx.selectChallenge(el.dataset.ch));
  }
  document.getElementById('btn-free').addEventListener('click', () => ctx.selectChallenge('free'));

  // Play bar wiring.
  document.getElementById('btn-play').addEventListener('click', () => ctx.togglePlay());
  document.getElementById('btn-ball').addEventListener('click', () => ctx.tools.selectTool('ball'));
  document.getElementById('btn-roll').addEventListener('click', () => ctx.challenges.rollCart());
  document.getElementById('btn-swing').addEventListener('click', () => ctx.challenges.swingBall());
  document.getElementById('btn-slow').addEventListener('click', (e) => { ctx.toggleSlowMo(); e.currentTarget.classList.toggle('active', ctx.slowMo); });
  document.getElementById('btn-reset').addEventListener('click', () => ctx.resetBuild());

  let flashTimer = null;
  function flash(msg, holdMs = 2200) {
    const el = document.getElementById('flash');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => el.classList.remove('show'), holdMs);
  }

  function showBanner(title, sub, stars) {
    const b = document.getElementById('banner');
    document.getElementById('banner-title').textContent = title;
    document.getElementById('banner-sub').textContent = sub || '';
    document.getElementById('banner-stars').textContent = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
    b.classList.remove('hidden');
  }
  function hideBanner() { document.getElementById('banner').classList.add('hidden'); }

  const meterEl = document.getElementById('meter');
  const meterFill = document.getElementById('meter-fill');
  function setMeter(label, frac, valueText) {
    document.getElementById('meter-label').textContent = label;
    meterFill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
    document.getElementById('meter-value').textContent = valueText;
    meterEl.classList.remove('hidden');
  }
  function hideMeter() { meterEl.classList.add('hidden'); }
  function showHeroTitle() { document.getElementById('hero-title').classList.remove('hidden'); }
  function hideHeroTitle() { document.getElementById('hero-title').classList.add('hidden'); }

  return {
    flash, showBanner, hideBanner, setMeter, hideMeter, showHeroTitle, hideHeroTitle,
    setSelectedPart(type) {
      for (const [t, b] of Object.entries(toolBtns)) b.classList.toggle('active', t === type);
    },
    setSelectedTool(tool) {
      toolBtns.weld.classList.toggle('active', tool === 'weld');
      toolBtns.delete.classList.toggle('active', tool === 'delete');
      document.getElementById('btn-ball').classList.toggle('active', tool === 'ball');
      if (tool === 'place') { toolBtns.weld.classList.remove('active'); toolBtns.delete.classList.remove('active'); }
    },
    setChallenge(name) {
      document.getElementById('chip').textContent = CHALLENGES[name].chip;
      for (const el of document.querySelectorAll('.card')) el.classList.toggle('active', el.dataset.ch === name);
      document.getElementById('btn-roll').classList.toggle('hidden', name !== 'bridge');
      document.getElementById('btn-swing').classList.toggle('hidden', name !== 'cargo');
      document.getElementById('title-screen').classList.add('hidden');
    },
    setPartsUsed(used, budget) {
      document.getElementById('parts-counter').textContent = `Parts ${used} / ${budget}`;
    },
    setMode(mode) {
      document.getElementById('mode-pill').textContent = mode.toUpperCase();
      document.getElementById('mode-pill').classList.toggle('play', mode === 'play');
      document.getElementById('btn-play').textContent = mode === 'play' ? '⏸ BUILD' : '▶ PLAY';
    },
    showTitle() { document.getElementById('title-screen').classList.remove('hidden'); },
    hideTitle() { document.getElementById('title-screen').classList.add('hidden'); },
  };
}
