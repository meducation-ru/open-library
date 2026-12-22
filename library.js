"use strict";
// Match the specialty itself, not the same letters inside an unrelated word.
function topicMatches(word, isENT, text) {
  if (word === 'лор' || word === 'ent') return isENT;
  return text.includes(word);
}
// Keep short terms (IgG, ТТГ) intact. Search Russian word forms by shared stem.
function stem(word) {
  if (word.length < 5 || !/^[а-я]+$/.test(word)) return word;
  const prefix = word.replace(/(иями|ами|ями|ого|его|ому|ему|ыми|ими|ая|яя|ой|ей|ый|ий|ое|ее|ую|юю|ые|ие|ах|ях|ов|ев|ом|ем|ым|им|ых|их|ам|ям|а|я|ы|и|о|е|у|ю|ь)$/, '');
  return prefix.length < 4 ? word : prefix;
}
const article = document.querySelector('article');
const url = document.querySelector('link[rel="canonical"]').href;
if (article) {
  article.dataset.url = url;
  document.querySelector('.controls').hidden = false;
  document.querySelector('#print').onclick = () => window.print();
  document.querySelector('#share').onclick = async e => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = 'Ссылка скопирована';
      setTimeout(() => button.textContent = document.getElementById('session') ? 'Ссылка на тему' : 'Скопировать ссылку', 2500);
    } catch {
      window.prompt('Скопируйте адрес страницы', url);
    }
  };
}
const input = document.getElementById('query');
if (input) {
  const clean = s => s.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  const skip = new Set('в во из к с со без и а как ли для у на от по при что или о об'.split(' '));
  // Form names and familiar abbreviations. Keep the original title for ranking.
  const aliases = new Map();
  for(const words of [
    'тренажер тренажеры тренировка симулятор тест квиз упражнения задачи задания',
    'фото снимок снимки фотоизображение фотография фотографии изображение изображения кадры',
    'узи эхография ультразвук', 'экг электрокардиограмма электрокардиография ecg ekg',
    'ктг кардиотокография кардиотокограмма ctg','отоскопия отлскопия отоскоп',
    'тимпанометрия тимпанограмма импедансометрия','спирометрия спирография спирограмма фвд',
    'гинекология гинеколог гинеколога','преподаватель преподаватели лектор автор спикер'
  ]){
    const [first,...others]=words.split(' ');
    for(const word of [first,...others]) aliases.set(stem(word),stem(first));
  }
  const token=word=>aliases.get(stem(word))||stem(word);
  const result = document.getElementById('result');
  const filters = document.querySelector('.filters');
  let kind = '';
  const loadIndex = file => fetch(new URL(file, location.href)).then(r => r.json());
  Promise.all([loadIndex('search.json'), loadIndex('directory.json').catch(() => [])]).then(groups => {
    const items = groups.flat();
    const rows = items.map(x=>{
      const text=clean(x.title+' '+x.area+' '+x.text+' '+x.kind);
      return {...x,key:text+' '+text.split(' ').map(token).join(' ')};
    });
    function match() {
      const words = clean(input.value).split(' ').filter(w=>w && !skip.has(w)).map(token);
      result.replaceChildren();
      filters.hidden = !input.value.trim() && !kind;
      if (!words.length && !kind) return;
      const hits = rows.filter(r => (!kind || r.kind === kind) && words.every(w => topicMatches(w, r.area === 'Оториноларингология', r.key)))
        .sort((a,b) => words.filter(w=>clean(b.title).includes(w)).length - words.filter(w=>clean(a.title).includes(w)).length);
      const hint = document.createElement('p');
      hint.textContent = hits.length ? 'Найдено материалов: '+hits.length : 'Совпадений нет. Попробуйте короткое название или выберите специальность ниже.';
      result.append(hint);
      if(!hits.length){
        const direct=document.createElement('a');direct.href='./practice/';
        direct.textContent='Посмотреть все тренажёры →';result.append(direct);
      }
      for (const hit of hits) {
        const a = document.createElement('a'), area = document.createElement('small');
        a.href = hit.url;
        if (hit.kind === 'Программа' || hit.kind === 'Бесплатная лекция') {
          const target = new URL(hit.url);
          target.search = new URLSearchParams({utm_source:'meducation_library', utm_medium:'referral',
            utm_campaign:'education', utm_content:'search-'+target.pathname.split('/').pop()});
          a.href = target.href;
        }
        area.textContent = hit.area+' · '+hit.kind;
        a.append(area,document.createTextNode(hit.title));
        result.append(a);
      }
    }
    function setKind(next) {
      kind = next;
      for (const button of filters.children) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
      match();
    }
    filters.onclick = event => {
      if (event.target.matches('button')) setKind(event.target.dataset.kind);
    };
    input.oninput = () => setKind(input.value.trim() ? kind : '');
    input.onfocus = () => {filters.hidden = false;};
    setKind('');
    document.getElementById('find').hidden = false;
    match();
  }).catch(()=>{document.getElementById('find').hidden=true;});
}

const referenceCopy = document.getElementById('reference-copy');
if (referenceCopy) {
  referenceCopy.hidden = false;
  referenceCopy.onclick = async () => {
    const date = new Intl.DateTimeFormat('ru-RU').format(new Date());
    const citation = document.getElementById('reference-text').textContent + ' (дата обращения ' + date + ').';
    try {
      await navigator.clipboard.writeText(citation);
      document.getElementById('reference-status').textContent = 'Скопировано';
    } catch {
      window.prompt('Скопируйте ссылку для списка литературы', citation);
    }
  };
}
const editionQuery = document.getElementById('edition-query');
if (editionQuery) {
  const clean = text => text.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  const cards = Array.from(document.querySelectorAll('.edition'), el =>
    ({el, key: clean(el.textContent + ' ' + el.id)}));
  function filterEditions() {
    const words = clean(editionQuery.value).split(' ').filter(Boolean);
    let n = 0;
    for (const card of cards) {
      card.el.hidden = !words.every(word => topicMatches(word, card.el.id === 'ent', card.key));
      if (!card.el.hidden) n++;
    }
    document.getElementById('edition-count').textContent = n
      ? 'Показано тем ' + n + ' из ' + cards.length
      : 'Совпадений нет. Попробуйте часть названия или очистите поле.';
  }
  editionQuery.oninput = filterEditions;
  document.getElementById('edition-filter').hidden = false;
  filterEditions();
}

const teacherFilter = document.getElementById('teacher-filter');
if (teacherFilter) {
  const clean = text => text.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  const query = document.getElementById('teacher-query');
  const area = document.getElementById('teacher-area');
  const checked = document.getElementById('teacher-verified');
  const cards = Array.from(document.querySelectorAll('.teacher'), el => ({
    el, areas: el.dataset.areas.split(' '), checked: el.dataset.checked === '1',
    key: clean(el.querySelector('h2').textContent + ' ' + el.dataset.topics)
  }));
  function filterTeachers() {
    const words = clean(query.value).split(' ').filter(Boolean).map(stem);
    let count = 0;
    for (const card of cards) {
      card.el.hidden = (area.value && !card.areas.includes(area.value))
        || (checked.checked && !card.checked)
        || !words.every(word => topicMatches(word, card.areas.includes('ent'), card.key));
      if (!card.el.hidden) count++;
    }
    document.getElementById('teacher-count').textContent = count
      ? 'Показано преподавателей ' + count + ' из ' + cards.length
      : 'Совпадений нет. Попробуйте часть фамилии или сбросьте фильтры.';
  }
  query.oninput = area.onchange = checked.onchange = filterTeachers;
  document.getElementById('teacher-reset').onclick = () => {
    query.value = area.value = '';
    checked.checked = false;
    filterTeachers();
    query.focus();
  };
  teacherFilter.hidden = false;
  filterTeachers();
}

// Без JavaScript и при долгом нажатии работает обычная ссылка на раздел.
for (const controls of document.querySelectorAll('[data-section-link]')) {
  const link = controls.querySelector('a');
  const status = controls.querySelector('[role="status"]');
  const target = new URL(url);
  target.search = '';
  target.hash = link.hash;
  link.textContent = 'Копировать ссылку';
  link.setAttribute('aria-label', link.getAttribute('aria-label').replace('Ссылка', 'Скопировать ссылку'));
  let timeout;
  link.addEventListener('click', async event => {
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    clearTimeout(timeout);
    status.textContent = '';
    controls.querySelector('input')?.remove();
    try {
      await navigator.clipboard.writeText(target.href);
      status.textContent = 'Скопировано';
      timeout = setTimeout(() => { status.textContent = ''; }, 2600);
    } catch {
      const field = document.createElement('input');
      field.readOnly = true;
      field.value = target.href;
      field.setAttribute('aria-label', 'Адрес раздела для копирования');
      controls.append(field);
      field.focus();
      field.select();
      field.setSelectionRange(0, field.value.length);
      status.textContent = 'Выберите «Скопировать» в меню выделенного текста.';
    }
  });
}
