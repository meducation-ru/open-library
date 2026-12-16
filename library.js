"use strict";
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
      setTimeout(() => button.textContent = 'Скопировать ссылку', 2500);
    } catch {
      window.prompt('Скопируйте адрес страницы', url);
    }
  };
}
const input = document.getElementById('query');
if (input) {
  const clean = s => s.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  const skip = new Set('в во из к с со без и а как ли для у на от по при что или о об'.split(' '));
  // Keep short terms (IgG, ТТГ) intact. Search Russian word forms by shared stem.
  function stem(word) {
    if (word.length < 5 || !/^[а-я]+$/.test(word)) return word;
    const prefix = word.replace(/(иями|ами|ями|ого|его|ому|ему|ыми|ими|ая|яя|ой|ей|ый|ий|ое|ее|ую|юю|ые|ие|ах|ях|ов|ев|ом|ем|ым|им|ых|их|ам|ям|а|я|ы|и|о|е|у|ю|ь)$/, '');
    return prefix.length < 4 ? word : prefix;
  }
  const result = document.getElementById('result');
  fetch(new URL('search.json', url)).then(r => r.json()).then(items => {
    const rows = items.map(x=>({...x,key:clean(x.title+' '+x.area+' '+x.text)}));
    function match() {
      const words = clean(input.value).split(' ').filter(w=>w && !skip.has(w)).map(stem);
      result.replaceChildren();
      if (!words.length) return;
      const hits = rows.filter(r => words.every(w => r.key.includes(w)))
        .sort((a,b) => words.filter(w=>clean(b.title).includes(w)).length - words.filter(w=>clean(a.title).includes(w)).length);
      const hint = document.createElement('p');
      hint.textContent = hits.length ? 'Найдено материалов: '+hits.length : 'Совпадений нет. Попробуйте короткое название или выберите специальность ниже.';
      result.append(hint);
      for (const hit of hits) {
        const a = document.createElement('a'), area = document.createElement('small');
        a.href = hit.url;
        area.textContent = hit.area+' · '+hit.kind;
        a.append(area,document.createTextNode(hit.title));
        result.append(a);
      }
    }
    input.oninput = match;
    document.getElementById('find').hidden = false;
    match();
  }).catch(()=>{document.getElementById('find').hidden=true;});
}
