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
  let limit = 4, selected, members;
  function render() {
    const term = el('search').value.trim().toLowerCase();
    const group = el('plantGroup').value;
    const found = ordered.filter(p => (!members || members.has(p.id)) && (!group || p.category === group)
      && [p.name, p.latin, p.id].some(s => s.toLowerCase().includes(term)));
    const cards = found.slice(0, limit).map(p => {
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.plant = p.id;
      card.setAttribute('aria-pressed', String(p.id === selected));
      const image = document.createElement('span');
      image.className = 'specimen';
      image.style.backgroundImage = 'url(plant-review/images/' + p.id + '.webp)';
      const name = document.createElement('strong');
      name.textContent = plantName(p);
      const latin = document.createElement('i');
      latin.textContent = p.name === 'Common name not recorded' ? label(p.category) : p.latin;
      card.append(image, name, latin);
      card.onclick = () => choose(p.id);
      const wrap=document.createElement('div'),add=document.createElement('button');
      const included=basketIds.has(p.id);wrap.className='plant-product';
      add.className='bag-action';add.dataset.addPlant=p.id;
      add.setAttribute('aria-pressed',String(included));
      add.textContent=included?'✓ In basket':'+ Add to basket';
      add.ariaLabel=(included?'Remove ':'Add ')+plantName(p)+(included?' from basket':' to basket');
      add.onclick=()=>{toggleBasket?.(p.id);};
      wrap.append(card,add);return wrap;
    });
    el('shelf').replaceChildren(...cards);
    el('shelfCount').textContent = found.length ? cards.length + ' of ' + found.length + ' species' : 'No plants match. Try another name or plant group.';
    el('morePlants').hidden = cards.length >= found.length;
  }
  function filter() { limit = 8; render(); }
  el('search').oninput = filter;
  el('plantGroup').onchange = filter;
  el('morePlants').onclick = () => {
    const previous = el('shelf').children.length;
    limit += 8;
    render();
    el('shelf').children[previous]?.firstElementChild.focus({preventScroll:true});
  };
  let basketIds=new Set(),toggleBasket;
  render();
  function select(id) {
    selected = id;
    for (const card of el('shelf').querySelectorAll('[data-plant]')) card.setAttribute('aria-pressed', String(card.dataset.plant === id));
  }
  function useCatalogue(ids) {
    members = ids ? new Set(ids) : null;
    el('search').value = ''; el('plantGroup').value = ''; limit = 4; render();
  }
  function basket(ids,toggle){basketIds=new Set(ids);toggleBasket=toggle;render();}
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
      const step={features:'design',holder:'choose',solve:'evaluate'}[id]||id;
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
