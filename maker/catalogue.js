import {cataloguePager} from './visual-catalogue.js';

const el = id => document.getElementById(id);
const label = group => group.replaceAll('_', ' ').replace(/^./, ch => ch.toUpperCase());
const featured = ['LAG-983', 'LAG-787', 'LAG-294', 'LAG-283'];

export const plantName = p => p.name === 'Common name not recorded' ? p.latin : p.name;

export function plantShelf(plants, choose, initialId) {
  const byId = new Map(plants.map(p => [p.id, p]));
  const front = byId.has(initialId) && !featured.includes(initialId) ? [initialId,...featured] : featured;
  const ordered = [...front.map(id => byId.get(id)).filter(Boolean), ...plants.filter(p => !front.includes(p.id))];
  const groups = [...new Set(plants.map(p => p.category))].sort();
  for (const group of groups) el('plantGroup').add(new Option(label(group), group));
  let page = 0, selected = initialId, members, basketIds = new Set(), toggleBasket;
  const pageSize = 8;
  const shelf = el('shelf'), footer = el('shelfCount').parentElement;
  const movePage = number => {
    page = number;
    render();
    footer.scrollIntoView({block:'nearest'});
  };
  const pager = cataloguePager('plants', movePage);
  const bottomPager = cataloguePager('plants', movePage);
  el('morePlants').hidden = true;
  footer.append(pager.bar);
  shelf.before(el('plantBag'),footer);
  shelf.after(bottomPager.bar);
  function showSelection(card, p) {
    const included = basketIds.has(p.id);
    card.setAttribute('aria-pressed',String(included));
    card.setAttribute('aria-label',(included?'Remove ':'Add ') + plantName(p) + (included?' from basket':' to basket'));
    card.querySelector('.plant-card-toggle').textContent = included ? '✓ In basket' : '+ Add to basket';
  }
  function render() {
    const term = el('search').value.trim().toLowerCase();
    const group = el('plantGroup').value;
    const found = ordered.filter(p => (!members || members.has(p.id)) && (!group || p.category === group)
      && [p.name, p.latin, p.id].some(s => s.toLowerCase().includes(term)));
    const pages = Math.ceil(found.length/pageSize);
    page = Math.max(0,Math.min(page,pages-1));
    const start = page * pageSize;
    const cards = found.slice(start,start+pageSize).map(p => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'plant-choice';
      card.dataset.addPlant = p.id;
      const image = document.createElement('img');
      image.className = 'plant-choice-image';
      image.alt = '';
      image.width = 360; image.height = 300;
      image.decoding = 'async'; image.loading = 'lazy';
      image.src = 'data/plant-cards/' + p.id + '.webp';
      const name = document.createElement('strong');
      name.textContent = plantName(p);
      const latin = document.createElement('i');
      latin.textContent = p.name === 'Common name not recorded' ? label(p.category) : p.latin;
      const state = document.createElement('span');
      state.className = 'plant-card-toggle';
      card.append(image, name, latin, state);
      showSelection(card,p);
      card.onclick = () => toggleBasket?.(p.id);
      const wrap = document.createElement('div'), details = document.createElement('button');
      wrap.className = 'plant-product';
      details.type = 'button';
      details.className = 'plant-details';
      details.dataset.plant = p.id;
      details.setAttribute('aria-pressed',String(selected===p.id));
      details.setAttribute('aria-label','View ' + plantName(p) + ' and its holder');
      details.textContent = 'Plant & holder details';
      details.onclick = () => {
        choose(p.id);
        el('plantName').closest('.plant-info').scrollIntoView({block:'center'});
        el('placeChosen').focus({preventScroll:true});
      };
      wrap.append(card,details); return wrap;
    });
    shelf.replaceChildren(...cards);
    el('shelfCount').textContent = found.length
      ? 'Showing ' + (start+1) + '–' + (start+cards.length) + ' of ' + found.length + ' species'
      : 'No plants match. Try another name or plant group.';
    pager.update(page,pages); bottomPager.update(page,pages);
  }
  function filter() { page = 0; render(); }
  el('search').oninput = filter;
  el('plantGroup').onchange = filter;
  render();
  function select(id) {
    selected = id;
    for (const card of el('shelf').querySelectorAll('[data-plant]')) card.setAttribute('aria-pressed', String(card.dataset.plant === id));
  }
  function useCatalogue(ids) {
    members = ids ? new Set(ids) : null;
    el('search').value = ''; el('plantGroup').value = ''; page = 0; render();
  }
  function basket(ids,toggle){
    basketIds=new Set(ids);toggleBasket=toggle;
    for (const card of shelf.querySelectorAll('[data-add-plant]')) showSelection(card,byId.get(card.dataset.addPlant));
  }
  return {select,useCatalogue,basket};
}

export function towerWindow(onCollapse) {
  const panel = el('towerWindow'), toggle = el('toggleTower'), mini = el('minTower');
  let origin, scroll;
  const stage=el('towerStage');
  const dockObserver=new IntersectionObserver(entries=>{
    const here=entries[0].isIntersecting;
    panel.classList.toggle('inline-live',here);
    if(here)minimise(false);
  },{rootMargin:'-64px 0px 0px 0px',threshold:0});
  dockObserver.observe(stage);
  const expanded = () => panel.classList.contains('expanded');
  function minimise(value) {
    panel.classList.toggle('mini', value);
    mini.textContent = value ? '+' : '−';
    mini.title = mini.ariaLabel = value ? 'Show tower preview' : 'Minimise tower preview';
  }
  function expand() {
    if (expanded()) return;
    origin = document.activeElement;
    scroll = window.scrollY;
    panel.close();
    panel.classList.add('expanded');
    document.documentElement.classList.add('tower-open');
    toggle.textContent = 'Done';
    toggle.title = toggle.ariaLabel = 'Return to the design steps';
    toggle.setAttribute('aria-expanded', 'true');
    panel.showModal();
    toggle.focus({preventScroll:true});
  }
  function collapse() {
    if (!expanded()) return;
    panel.close();
    panel.classList.remove('expanded');
    document.documentElement.classList.remove('tower-open');
    toggle.textContent = 'Expand';
    toggle.title = toggle.ariaLabel = 'Expand live tower';
    toggle.setAttribute('aria-expanded', 'false');
    panel.show();
    (origin?.isConnected ? origin : toggle).focus({preventScroll:true});
    window.scrollTo(0, scroll);
    onCollapse();
  }
  mini.onclick = () => minimise(!panel.classList.contains('mini'));
  toggle.onclick = () => expanded() ? collapse() : expand();
  el('tapTower').onclick = expand;
  panel.addEventListener('cancel', event => { event.preventDefault(); collapse(); });
  return {expand, collapse, expanded};
}

export function checkpoints(change) {
  const sections = [...document.querySelectorAll('.checkpoint')];
  const links = [...document.querySelectorAll('.workflow a')];
  let current, frame;
  function activate(id) {
    if (id === current) return;
    current = id;
    for (const a of links) {
      const step={hybrid:'design',features:'design',holder:'choose',solve:'evaluate'}[id]||id;
      if (a.hash === '#' + step) a.setAttribute('aria-current','step');
      else a.removeAttribute('aria-current');
    }
    change(id);
  }
  function watch() {
    frame = 0;
    if (document.querySelector('dialog:modal')) return;
    const atEnd = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const visible=sections.filter(s=>s.tagName!=='DETAILS'||s.open);
    const section = atEnd ? visible.at(-1) : visible.filter(s => s.getBoundingClientRect().top <= Math.min(innerHeight*.3,170)).at(-1);
    activate((section || sections[0]).id);
  }
  function queue() { if (!frame) frame = requestAnimationFrame(watch); }
  window.addEventListener('scroll', queue, {passive:true});
  window.addEventListener('resize', queue);
  // A keyboard user can reach a control before the section heading crosses the viewport.
  el('catalogue').addEventListener('focusin', e => {
    const section = e.target.closest('.checkpoint');
    if (section) activate(section.id);
  });
  watch();
  return id => {
    const destination=el(id);
    if(destination.tagName==='DETAILS')destination.open=true;
    destination.scrollIntoView({block:'start'});
    activate(id);
  };
}
