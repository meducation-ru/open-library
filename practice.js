"use strict";
(() => {
  const byId = id => document.getElementById(id);
  const prefix = 'meducation.practice.v1.';
  const root = new URL("./", document.currentScript.src);
  const lesson = byId('session');
  const recall = byId('recall');
  function read(key) {
    try { return JSON.parse(localStorage.getItem(prefix + key)) || {}; }
    catch { return {}; }
  }
  function write(key, value) {
    try { localStorage.setItem(prefix + key, JSON.stringify(value)); }
    catch {
      const note = byId('progress-note') || byId('storage-note');
      if (note) note.textContent = 'Браузер блокирует сохранение. Вы можете продолжить до закрытия страницы.';
    }
  }
  function event(name, topic) {
    // Local hook only. Never transmit answers, the question URL, or a visitor identifier.
    document.dispatchEvent(new CustomEvent('medu_practice', {detail: {name, topic}}));
  }
  function refresh() {
    for (const tile of document.querySelectorAll('a[data-topic]')) {
      const state = read(tile.dataset.topic);
      const done = Array.isArray(state.answers) ? state.answers.length : 0;
      tile.querySelector('.go').textContent = !done ? 'К заданиям →' :
        state.count === done ? 'Посмотреть результат →' : 'Продолжить · ' + done + ' из ' + state.count + ' →';
    }
  }
  refresh();
  window.addEventListener('pageshow', refresh);

  if (lesson) {
    const topic = lesson.dataset.lesson;
    const variant = new URL(location.href).searchParams.get('medu_variant');
    for (const link of document.querySelectorAll('a[data-course]')) {
      if (topic === 'otoscopy' && ['a','b'].includes(variant)) {
        const next = new URL(link.href);
        next.searchParams.set('medu_variant', variant);
        link.href = next.href;
      }
      link.addEventListener('click', () => event('course_click', topic));
    }
    const all = Array.from(lesson.querySelectorAll('.task'));
    const tracker = lesson.querySelector('.tracker');
    const summary = byId('summary');
    const next = byId('next');
    const retry = byId('retry');
    const restart = byId('restart');
    const version = lesson.dataset.version;
    const state = read(topic);
    let answers = state.version === version && Array.isArray(state.answers) &&
      state.answers.length <= all.length && state.answers.every((x,i) => Number.isInteger(x)
        && x >= 0 && x < all[i].querySelectorAll('input').length) ? state.answers : [];
    let order = all.map((_, i) => i);
    let step = answers.length;
    let checked = false;
    const missed = () => answers.flatMap((answer, i) => answer === Number(all[i].dataset.correct) ? [] : [i]);
    const store = () => write(topic, {version, answers, count:all.length});
    function show(focus) {
      checked = false;
      const finished = step === order.length;
      const active = all[order[step]];
      for (const task of all) task.hidden = task !== active;
      summary.hidden = !finished;
      next.hidden = true;
      retry.hidden = !finished || missed().length === 0;
      restart.hidden = step === 0 && order.length === all.length && answers.length === 0;
      const progress = tracker.querySelector('progress');
      progress.max = order.length;
      progress.value = step;
      tracker.querySelector('span').textContent = finished ? 'Завершено' :
        'Задание ' + (step + 1) + ' из ' + order.length;
      if (finished) {
        summary.querySelector('p').textContent = 'Верных ответов ' + (all.length - missed().length) +
          ' из ' + all.length + (missed().length ? '. Можно ещё раз разобрать ошибки.' : '. Вы прошли всю тему.');
        if (focus) summary.focus();
        return;
      }
      const check = active.querySelector('.check');
      check.hidden = false;
      check.disabled = true;
      const detail = active.querySelector('details');
      detail.open = false;
      detail.hidden = true;
      for (const radio of active.querySelectorAll('input')) {
        radio.checked = false;
        radio.disabled = false;
        radio.parentNode.classList.remove('correct','wrong');
      }
      if (focus) {
        active.querySelector('h2').focus({preventScroll:true});
        // Align the next task after the previous explanation has collapsed.
        requestAnimationFrame(() => {
          if (!active.hidden) tracker.scrollIntoView({block:'start'});
        });
      }
    }
    for (const [i, task] of all.entries()) {
      const check = task.querySelector('.check');
      const detail = task.querySelector('details');
      task.onchange = () => {check.disabled = false;};
      check.onclick = () => {
        const selected = task.querySelector('input:checked');
        if (!selected || checked || i !== order[step]) return;
        checked = true;
        if (!answers.length) event('start', topic);
        answers[i] = Number(selected.value);
        store();
        const correct = selected.value === task.dataset.correct;
        for (const radio of task.querySelectorAll('input')) {
          radio.disabled = true;
          if (radio.value === task.dataset.correct) radio.parentNode.classList.add('correct');
          else if (radio.checked) radio.parentNode.classList.add('wrong');
        }
        detail.querySelector('.verdict').textContent = correct ? 'Верно' : 'Правильный ответ';
        detail.hidden = false;
        detail.open = true;
        check.hidden = true;
        next.hidden = false;
        next.textContent = step + 1 < order.length ? 'Следующее задание →' : 'Мой результат →';
        tracker.querySelector('progress').value = step + 1;
        event('explanation', topic);
        if (step + 1 === order.length) event('complete', topic);
        detail.querySelector('.feedback').focus();
      };
    }
    next.onclick = () => { if (checked) { step++; show(true); } };
    retry.onclick = () => { order = missed(); step = 0; show(true); };
    restart.onclick = () => {
      answers = []; order = all.map((_, i) => i); step = 0; store(); show(true);
    };
    tracker.hidden = lesson.querySelector('.steps').hidden = false;
    byId('storage-note').textContent += ' Результат сохраняется в этом браузере. Удалить его можно в разделе «Практика».';
    show(false);
  }

  if (recall) {
    const deck = byId('deck');
    const saved = read('cards');
    const choices = new Set(Array.from(deck.options, o => o.value));
    const reveal = byId('reveal');
    const answer = byId('answer');
    const link = byId('original');
    const grade = byId('grade');
    const note = byId('progress-note');
    const section = recall.querySelector('.recall-body');
    let questions, pool, current, request = 0;
    function draw(focus) {
      ++request;
      current = pool[0];
      reveal.disabled = false;
      reveal.hidden = !current;
      grade.hidden = link.hidden = true;
      answer.replaceChildren();
      byId('remaining').textContent = current ? current.area + ' · Осталось ' + pool.length : 'Повторение';
      byId('ask').textContent = current ? current.title : deck.value === 'saved'
        ? 'Отложенных вопросов пока нет' : 'Все вопросы этой подборки пройдены';
      if (current) {
        link.href = current.url;
        link.hidden = false;
      }
      if (focus) section.focus();
    }
    function start() {
      pool = questions.filter(item => deck.value === 'all' ||
        (deck.value === 'saved' ? saved[item.url] === true : deck.value === item.subject));
      draw(false);
    }
    reveal.onclick = async () => {
      const own = ++request;
      reveal.disabled = true;
      try {
        const page = await fetch(current.url, {mode:'same-origin'});
        if (!page.ok) throw Error();
        const html = new DOMParser().parseFromString(await page.text(), 'text/html');
        const body = html.querySelector('.answer-content');
        if (!body || body.querySelector('script,iframe,form')) throw Error();
        if (own !== request) return;
        // Only the current published answer, including contraindications, primary sources and review.
        answer.replaceChildren(body);
        const review = html.querySelector('.review');
        if (review) answer.append(review);
        reveal.hidden = true;
        grade.hidden = false;
        answer.tabIndex = -1;
        answer.focus();
      } catch {
        if (own !== request) return;
        answer.textContent = 'Ответ не загрузился. Откройте его по ссылке ниже.';
        reveal.disabled = false;
      }
    };
    function mark(again) {
      if (!current || grade.hidden) return;
      if (again) saved[current.url] = true;
      else delete saved[current.url];
      write('cards', saved);
      pool.shift();
      draw(true);
    }
    byId('later').onclick = () => mark(true);
    byId('known').onclick = () => mark(false);
    deck.onchange = start;
    note.hidden = false;
    byId('clear-practice').onclick = () => {
      if (!confirm('Удалить результаты всех заданий и отложенные вопросы в этом браузере?')) return;
      try {
        for (const topic of [...document.querySelectorAll('[data-topic]')].map(a => a.dataset.topic).concat('cards'))
          localStorage.removeItem(prefix + topic);
        for (const key of Object.keys(saved)) delete saved[key];
        refresh();
        if (questions) start();
        note.querySelector('[role="status"]').textContent = 'Прогресс удалён.';
      } catch { note.textContent = 'Браузер не дал удалить прогресс.'; }
    };
    const key = new URL(location.href).searchParams.get('area');
    if (choices.has(key)) deck.value = key;
    window.addEventListener('pageshow', e => {
      if (!e.persisted || !questions) return;
      for (const key of Object.keys(saved)) delete saved[key];
      Object.assign(saved, read('cards'));
      start();
    });
    fetch(new URL('search.json', root)).then(r => r.json()).then(list => {
      questions = list.filter(item => item.kind === 'Ответ' && item.url.startsWith(root.pathname));
      start();
      recall.hidden = false;
    }).catch(() => { recall.hidden = true; });
  }
})();
