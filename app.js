const $ = id => document.getElementById(id);
const SHELL_NAMES = 'KLMNOPQ';
const elements = window.ELEMENTS;
const dialog = $('dialog');

/* ---------- Language ---------- */
const LANG_KEY = 'periodic-table-lang';
let lang = navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en';
try {
  const saved = localStorage.getItem(LANG_KEY);
  if (saved in I18N) lang = saved;
} catch { /* Storage can be blocked; the toggle still works for this visit. */ }
let t = I18N[lang];

// Name, discoverer, summary and link in the current language.
const text = el => lang === 'vi' ? ELEMENTS_VI[el.s] : el;
// Vietnamese writes decimals with a comma.
const num = n => lang === 'vi' ? String(n).replace('.', ',') : String(n);
// Lower case without accents, so "vang" finds "Vàng".
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

function applyLanguage() {
  t = I18N[lang];
  document.documentElement.lang = lang;
  document.title = t.title;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t[node.dataset.i18n];
  for (const attr of ['aria-label', 'placeholder']) {
    for (const node of document.querySelectorAll(`[data-i18n-${attr}]`)) node.setAttribute(attr, t[node.getAttribute(`data-i18n-${attr}`)]);
  }
  $('credit').innerHTML = t.credit;
  for (const b of $('lang').children) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  for (const b of $('legend').children) b.textContent = t.categories[b.dataset.cat];
  elements.forEach((el, i) => {
    const { name } = text(el);
    cells[i].setAttribute('aria-label', t.cell(name, el.s, el.n));
    cells[i].querySelector('.nm').textContent = name;
  });
  showPlayState();
  applyFilter();
}
$('lang').addEventListener('click', e => {
  const choice = e.target.closest('button')?.dataset.lang;
  if (!choice) return;
  lang = choice;
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* See above. */ }
  applyLanguage();
});

/* ---------- Table ---------- */
const cells = elements.map(el => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'cell';
  b.dataset.cat = el.cat;
  b.style.gridArea = `${el.y} / ${el.x}`;
  b.tabIndex = el.n === 1 ? 0 : -1;
  b.innerHTML = `<span><span class="num">${el.n}</span><span class="sym">${el.s}</span><span class="nm"></span></span>`;
  b.addEventListener('click', () => open(el));
  b.addEventListener('focus', () => {
    cells.forEach(c => { c.tabIndex = -1; });
    b.tabIndex = 0;
  });
  $('table').append(b);
  return b;
});
for (const [row, text] of [[6, '57–71'], [7, '89–103']]) {
  const s = document.createElement('div');
  s.className = 'series';
  s.style.gridArea = `${row} / 3`;
  s.textContent = text;
  $('table').append(s);
}
$('table').insertAdjacentHTML('beforeend', '<div class="gap"></div>');

// Arrow keys move to the nearest element in that direction.
$('table').addEventListener('keydown', e => {
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const from = elements[cells.indexOf(e.target)];
  if (!dir || !from) return;
  e.preventDefault();
  let best = null, bestDistance = Infinity;
  for (const el of elements) {
    const dx = el.x - from.x, dy = el.y - from.y;
    const along = dx * dir[0] + dy * dir[1];
    const across = Math.abs(dir[0] ? dy : dx);
    if (along <= 0 || (dir[0] && across)) continue;
    const distance = along + across * 10;
    if (distance < bestDistance) { best = el; bestDistance = distance; }
  }
  if (best) cells[best.n - 1].focus();
});

/* ---------- Search and filter ---------- */
let activeCat = null;
for (const key of Object.keys(I18N.en.categories)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.cat = key;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    activeCat = activeCat === key ? null : key;
    for (const other of $('legend').children) other.setAttribute('aria-pressed', String(other.dataset.cat === activeCat));
    applyFilter();
  });
  $('legend').append(b);
}

function matches() {
  const q = fold($('search').value.trim());
  // Match names in both languages, whichever is showing.
  const names = el => [el.name, ELEMENTS_VI[el.s].name, ELEMENTS_VI[el.s].alt ?? ''].map(fold);
  const found = elements.filter(el => (!activeCat || el.cat === activeCat) &&
    (!q || (/^\d+$/.test(q) ? el.n === Number(q) : names(el).some(n => n.includes(q)) || el.s.toLowerCase() === q)));
  // Exact symbol first, then names that start with the query.
  const rank = el => el.s.toLowerCase() === q ? 0 : names(el).includes(q) ? 1 : names(el).some(n => n.startsWith(q)) ? 2 : 3;
  return q ? found.sort((a, b) => rank(a) - rank(b)) : found;
}
function applyFilter() {
  const found = new Set(matches());
  elements.forEach((el, i) => cells[i].classList.toggle('dim', !found.has(el)));
  $('empty').textContent = found.size ? '' : t.empty;
  if (found.size && found.size < elements.length) revealMatch([...found]);
}
// On phones the table scrolls sideways: if every match is off screen, scroll to the first one.
function revealMatch(found) {
  const box = $('scroller');
  if (box.scrollWidth <= box.clientWidth) return;
  const view = box.getBoundingClientRect();
  const rects = found.map(el => cells[el.n - 1].getBoundingClientRect());
  if (rects.some(c => c.left >= view.left && c.right <= view.right)) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.scrollBy({ left: rects[0].left - view.left - (view.width - rects[0].width) / 2, behavior: smooth ? 'smooth' : 'auto' });
}
$('search').addEventListener('input', applyFilter);
$('search').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.value.trim()) return;
  const [first] = matches();
  if (first) open(first);
});

/* ---------- Details ---------- */
let viewer = null;
let current = null;
try {
  viewer = new AtomViewer($('canvas'));
  viewer.playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
} catch (err) {
  console.error(err);
  $('canvas').hidden = true;
  $('stage-error').hidden = false;
  document.querySelector('.controls').hidden = true;
}

const round = (n, digits) => String(Number(n.toFixed(digits)));
const temperature = k => k == null ? null : `${num(round(k - 273.15, 1)).replace('-', '−')} °C (${num(round(k, 1))} K)`;

function open(el) {
  current = el;
  const { name, alt, disc, sum, url } = text(el);
  // For unstable elements the mass is that of a representative isotope.
  const neutrons = Math.round(el.mass) - el.n;
  dialog.dataset.cat = el.cat;
  $('d-symbol').textContent = el.s;
  $('d-name').textContent = name;
  $('d-sub').textContent = t.sub(el.n, t.categories[el.cat]);
  $('d-summary').textContent = sum;
  $('d-config').innerHTML = el.config.replace(/([spdf])(\d+)/g, '$1<sup>$2</sup>') + (el.predicted ? ` (${t.predicted})` : '');
  $('k-p').textContent = t.protons(el.n);
  $('k-n').textContent = t.neutrons(neutrons);
  $('k-e').textContent = t.electrons(el.n);
  $('canvas').setAttribute('aria-label', t.model(name, t.protons(el.n), t.neutrons(neutrons), el.shells.join(', ')));

  let pinned = -1;
  $('d-shells').replaceChildren(...el.shells.map((count, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<small>${SHELL_NAMES[i]}</small>${count}`;
    b.setAttribute('aria-label', t.highlight(SHELL_NAMES[i], t.electrons(count)));
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('mouseenter', () => viewer?.highlight(i));
    b.addEventListener('mouseleave', () => viewer?.highlight(pinned));
    b.addEventListener('click', () => {
      pinned = pinned === i ? -1 : i;
      [...$('d-shells').children].forEach((x, k) => x.setAttribute('aria-pressed', String(k === pinned)));
      viewer?.highlight(pinned);
    });
    return b;
  }));

  const props = [
    ...(alt ? [['alt', alt]] : []),
    ['mass', `${num(el.mass)} u`],
    ['phase', t.phases[el.phase]],
    ['melt', temperature(el.melt)],
    ['boil', temperature(el.boil)],
    ['radius', `${el.radius} pm (${t.covalent})`],
    ['density', el.density == null ? null : `${num(el.density)} ${el.dunit}`],
    ['en', el.en == null ? null : `${num(el.en)} (Pauling)`],
    ['ion', el.ion == null ? null : `${num(el.ion)} kJ/mol`],
    ['group', el.group ?? t.noGroup],
    ['period', el.period],
    ['block', el.block],
    ['disc', disc],
  ];
  $('d-props').replaceChildren(...props.map(([key, value]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = t.props[key];
    dd.textContent = value ?? t.noData;
    row.append(dt, dd);
    return row;
  }));
  $('d-link').href = url;
  $('d-link').textContent = t.more(name);

  for (const [id, other] of [['prev', elements[el.n - 2]], ['next', elements[el.n]]]) {
    $(id).disabled = !other;
    $(id).querySelector('span').textContent = other ? text(other).name : '';
  }

  if (!dialog.open) {
    dialog.showModal();
    $('details').focus();
  }
  // The button just used may have been disabled (first or last element), which drops focus.
  if (!dialog.contains(document.activeElement) || document.activeElement === dialog) $('details').focus();
  $('details').scrollTop = 0;
  viewer?.show(el.n, neutrons, el.shells);
  viewer?.start();
  history.replaceState(null, '', `#${el.s}`);
}

const step = by => {
  const el = elements[current.n - 1 + by];
  if (el) open(el);
};
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
$('close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
dialog.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
dialog.addEventListener('close', () => {
  viewer?.stop();
  history.replaceState(null, '', location.pathname + location.search);
  cells[current.n - 1].focus();
});

const showPlayState = () => { $('play').textContent = viewer?.playing ? t.pause : t.play; };
$('play').addEventListener('click', () => { viewer.playing = !viewer.playing; showPlayState(); });
$('zoom-in').addEventListener('click', () => viewer.zoomBy(1.25));
$('zoom-out').addEventListener('click', () => viewer.zoomBy(0.8));
$('reset').addEventListener('click', () => viewer.resetView());
applyLanguage();

/* Links such as index.html#Fe open that element directly. */
function openFromHash() {
  const symbol = decodeURIComponent(location.hash.slice(1)).toLowerCase();
  const el = symbol && elements.find(x => x.s.toLowerCase() === symbol);
  if (el) open(el);
}
window.addEventListener('hashchange', openFromHash);
openFromHash();
