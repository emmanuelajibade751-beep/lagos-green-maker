function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function button(text, action) {
  const element = node('button', '', text);
  element.type = 'button';
  element.onclick = action;
  return element;
}

export function cataloguePager(name, go) {
  const bar = node('div', 'catalogue-pager');
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','Pages of ' + name);
  let page = 0, pageCount = 0;
  const previous = button('←', () => go(page - 1));
  const next = button('→', () => go(page + 1));
  previous.setAttribute('aria-label', 'Previous page of ' + name);
  next.setAttribute('aria-label', 'Next page of ' + name);
  const pageSelect = node('select');
  pageSelect.setAttribute('aria-label', 'Page of ' + name);
  pageSelect.onchange = () => go(Number(pageSelect.value));
  bar.append(previous, pageSelect, next);
  return {
    bar,
    update(current, total) {
      page = current;
      if (pageCount !== total) {
        pageCount = total;
        pageSelect.replaceChildren(...Array.from({length: total}, (_, i) =>
          new Option('Page ' + (i + 1) + ' of ' + total, String(i))));
      }
      pageSelect.value = String(page);
      previous.disabled = page === 0;
      next.disabled = page + 1 >= total;
      bar.hidden = total < 2;
    }
  };
}

export const towerCardImage = (id, twisted = false) =>
  'data/tower-cards/' + id + '-' + (twisted ? 'twist' : 'straight') + '.webp';

export function towerCatalogue(cases, choose) {
  const mount = document.getElementById('towerCatalogue');
  const byId = new Map(cases.map(item => [item.id, item]));
  const dialog = node('dialog', 'design-catalogue-dialog');
  dialog.id = 'designCatalogueDialog';
  dialog.setAttribute('aria-labelledby', 'designCatalogueHeading');
  const heading = node('h2', '', 'Tower catalogue');
  heading.id = 'designCatalogueHeading';
  const header = node('div', 'design-catalogue-heading');
  const close = button('Close', () => dialog.close());
  const buildHybrid=button('Build a hybrid balcony',()=>{
    dialog.close();
    if(location.hash!=='#hybrid')location.hash='hybrid';
    const panel=document.getElementById('hybrid');panel.open=true;
    panel.scrollIntoView({block:'start'});panel.querySelector('summary').focus({preventScroll:true});
  });
  const actions=node('div','catalogue-heading-actions');actions.append(buildHybrid,close);
  header.append(heading,actions);
  const filters = node('div', 'design-catalogue-filters');
  const search = node('input');
  search.type = 'search';
  search.placeholder = 'Name, pattern or case code';
  const family = node('select');
  family.add(new Option('All families', ''));
  for (const f of [...new Set(cases.map(c => c.family))].sort()) family.add(new Option(f, f));
  for (const [title, control] of [['Find a tower', search], ['Strategy family', family]]) {
    const label = node('label', '', title);
    label.append(control);
    filters.append(label);
  }
  const forms = node('div', 'switch');
  forms.setAttribute('role','group');
  forms.setAttribute('aria-label','Tower forms to browse');
  const switchForm = value => { browseTwist = value; page = 0; render(); };
  const straight = button('Straight', () => switchForm(false));
  const twisted = button('Twisted 45°', () => switchForm(true));
  forms.append(straight,twisted);
  filters.append(forms);
  const gallery = node('div', 'tower-card-grid');
  gallery.setAttribute('aria-label','Tower designs');
  const results = node('div', 'catalogue-results');
  results.setAttribute('role','status');
  const scroller = node('div', 'design-catalogue-scroll');
  const pager = cataloguePager('tower designs', i => { page = i; render(); });
  const tools = node('div', 'design-catalogue-tools');
  tools.append(results, pager.bar);
  scroller.append(gallery);
  dialog.append(header, filters, tools, scroller);
  document.body.append(dialog);
  const quick = node('div', 'tower-quick');
  quick.setAttribute('aria-label','Tower choices');
  const browse = button('Browse all ' + cases.length*2 + ' tower forms', () => {
    browseTwist = currentTwist;
    search.value = '';
    family.value = '';
    page = 0;
    render();
    dialog.showModal();
    search.focus({preventScroll:true});
  });
  browse.setAttribute('aria-haspopup','dialog');
  browse.setAttribute('aria-controls',dialog.id);
  browse.className = 'browse-towers';
  const bar = node('div','tower-catalogue-tools');
  const switchNode = document.getElementById('straight').parentElement;
  switchNode.setAttribute('role','group');
  switchNode.setAttribute('aria-label','Form of the live tower');
  bar.append(browse, switchNode);
  // Keep the app's original <select> nodes connected for case restoration,
  // solver previews and external links. Cards now own the visible chooser.
  document.getElementById('family').closest('.modelbar').hidden = true;
  mount.append(quick, bar);
  let current = null, currentTwist = false, browseTwist = false, page = 0;
  const pageSize = 20;
  function chooseItem(item, twist) {
    if (dialog.open) dialog.close();
    if (item.id !== current || twist !== currentTwist) choose(item.id, twist);
  }
  function card(item, twist) {
    const b = button('', () => chooseItem(item, twist));
    b.className = 'tower-choice';
    b.dataset.caseId = item.id;
    b.dataset.twisted = twist;
    b.setAttribute('aria-pressed', String(current === item.id && currentTwist === twist));
    const img = node('img');
    img.src = towerCardImage(item.id, twist);
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.width = 268;
    img.height = 310;
    const caption = node('span','tower-choice-caption');
    caption.append(node('strong','',item.name.replaceAll(' - ',' · ')),
      node('small','',[item.code,item.stage,twist?'45° twist':'Straight'].filter(Boolean).join(' · ')));
    b.append(img,caption);
    return b;
  }
  function render() {
    const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matches = cases.filter(item => {
      if (family.value && item.family !== family.value) return false;
      const description = [item.code,item.family,item.name,item.stage].join(' ').toLowerCase();
      return words.every(term => description.includes(term));
    });
    straight.setAttribute('aria-pressed',String(!browseTwist));
    twisted.setAttribute('aria-pressed',String(browseTwist));
    const pages = Math.ceil(matches.length/pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const start = page * pageSize;
    gallery.replaceChildren(...matches.slice(start,start+pageSize).map(item=>card(item,browseTwist)));
    results.textContent = matches.length
      ? 'Showing ' + (start+1) + '–' + Math.min(matches.length,start+pageSize) + ' of ' + matches.length + ' designs'
      : words.some(w=>'hybrid'.includes(w))?'Use “Build a hybrid balcony” above to combine profiles on your current tower.':'No matching towers. Change the search or strategy family.';
    pager.update(page,pages);
    scroller.scrollTop = 0;
  }
  function select(id, twist) {
    if (!byId.has(id)) return;
    const restoreFocus = quick.contains(document.activeElement);
    current=id; currentTwist=twist;
    const quickIds = [...new Set([id,5,254,255,1])].slice(0,4);
    quick.replaceChildren(...quickIds.filter(key=>byId.has(key)).map(key=>card(byId.get(key),twist)));
    if (restoreFocus) quick.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    if (dialog.open) render();
  }
  search.oninput = family.onchange = () => { page=0; render(); };
  return {select};
}
