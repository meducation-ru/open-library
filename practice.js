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
  // The review dates are calendar days in the browser's own time zone.
  const intervals = [1,3,7,14,30,60];
  function dateKey(days=0) {
    const d = new Date();
    d.setDate(d.getDate()+days);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  const short = key => key.split('-').reverse().join('.');
  const due = record => record && typeof record.day==='string' && record.day<=dateKey();
  function schedule(was, success) {
    const level = success ? Math.min((was?.level||0)+1,intervals.length-1) : 0;
    return {level,day:dateKey(intervals[level])};
  }
  function node(tag, text, parent, style) {
    const item = document.createElement(tag);
    item.textContent = text;
    if (style) item.className=style;
    parent.append(item);
    return item;
  }
  const fraction = (x,n) => x+' из '+n;
  function refresh() {
    const panel=byId('study-panel'), plan=byId('review-plan'), history=byId('history');
    const later=[];
    let weakest;
    if(panel) {plan.replaceChildren();history.replaceChildren();}
    for (const tile of document.querySelectorAll('a[data-topic]')) {
      const state = read(tile.dataset.topic);
      const valid = state.version===tile.dataset.version || state.version===tile.dataset.legacy;
      const done = valid && Array.isArray(state.answers) ? state.answers.length : 0;
      tile.querySelector('.go').textContent = !done ? 'К заданиям →' :
        state.count===done ? 'Посмотреть результат →' : 'Продолжить · '+fraction(done,state.count)+' →';
      if (!panel || !valid) continue;
      const name=tile.querySelector('strong').textContent;
      const events=Array.isArray(state.history)?state.history:[];
      const last=events.at(-1);
      const dates=done===state.count ? Object.values(state.plan||{}).filter(x=>x?.day) : [];
      const count=dates.filter(due).length;
      if(!count && last && last.score<state.count && (!weakest || last.score/state.count<weakest.ratio))
        weakest={name,ratio:last.score/state.count,link:tile.href};
      if (count) node('a',name+' · '+count,plan,'practice-chip').href=tile.href+'?review=due';
      later.push(...dates.filter(x=>!due(x)).map(x=>x.day));
      if (!last && !done) continue;
      const line=node('a','',history,'history-link');
      line.href=tile.href;
      node('strong',name,line);
      const first=events.at(0);
      const trend=events.length>1 ? 'Сначала '+first.score+', последняя попытка '+fraction(last.score,state.count) :
        last ? 'С первого раза '+fraction(last.score,state.count) : '';
      const progress=done && done<state.count ? 'Пройдено '+fraction(done,state.count) : '';
      node('span',[trend,progress].filter(Boolean).join(' · ')+(trend||progress?'':'Посмотреть результат')+' →',line);
    }
    if(panel) {
      const records=Object.values(read('intervals'));
      const n=records.filter(due).length;
      if (n) node('a','Карточки · '+n,plan,'practice-chip').href='#repeat';
      later.push(...records.filter(x=>x?.day&&!due(x)).map(x=>x.day));
      panel.hidden=!plan.children.length && !history.children.length && !later.length;
      const label=document.createElement('p');
      label.textContent=plan.children.length ? 'Пора повторить' :
        later.length ? 'Ближайшее повторение '+short(later.sort()[0]) : 'Результаты на этом устройстве';
      plan.prepend(label);
      if(weakest) node('a','Стоит повторить · '+weakest.name,plan,'practice-chip').href=weakest.link;
    }
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  window.addEventListener('storage',refresh);

  if (lesson) {
    const topic = lesson.dataset.lesson;
    window.addEventListener('storage', e=>{
      if(e.key===null || e.key===prefix+topic) location.reload();
    });
    const variant = new URL(location.href).searchParams.get('medu_variant');
    for (const link of document.querySelectorAll('a[data-course]')) {
      if (topic === 'otoscopy' && ['a','b'].includes(variant)) {
        const dest = new URL(link.href);
        dest.searchParams.set('medu_variant',variant);
        link.href=dest.href;
      }
      link.addEventListener('click',()=>event('course_click',topic));
    }
    const all=Array.from(lesson.querySelectorAll('.task'));
    const tracker=lesson.querySelector('.tracker');
    const summary=byId('summary'), next=byId('next'), retry=byId('retry'), restart=byId('restart');
    const steps=lesson.querySelector('.steps'), reviewDetail=byId('review-detail');
    const version=lesson.dataset.version;
    const saved=read(topic);
    const count=all.length;
    const indexes=all.map((_,i)=>i);
    const validAnswer=(x,i)=>Number.isInteger(x) && x>=0 && x<all[i].querySelectorAll('input').length;
    const validList=list=>Array.isArray(list) && list.length<=count && list.every(validAnswer);
    const compatible=saved.version===version || saved.version===lesson.dataset.legacy;
    let answers=compatible && validList(saved.answers) ? saved.answers : [];
    let initial=compatible && validList(saved.initial) && saved.initial.length===answers.length ? saved.initial : [...answers];
    const history=compatible && Array.isArray(saved.history)?saved.history:[];
    const plan=compatible && saved.plan && typeof saved.plan==='object'?saved.plan:{};
    const right=i=>Number(all[i].dataset.correct);
    const misses=list=>list.flatMap((x,i)=>x===right(i)?[]:[i]);
    const store=()=>write(topic,{version,answers,initial,count,history,plan});
    const title=i=>all[i].querySelector('h2').lastChild.textContent;
    let order=indexes, step=answers.length, mode='attempt', checked=false;
    if (saved.version===lesson.dataset.legacy && answers.length) store();
    window.addEventListener('pageshow',e=>{
      if(e.persisted && JSON.stringify(read(topic))!==JSON.stringify(answers.length || history.length ?
         {version,answers,initial,count,history,plan}:saved))location.reload();
    });
    function focusStep(target,anchor=target) {
      target.focus({preventScroll:true});
      requestAnimationFrame(()=>{if (target.getClientRects().length) anchor.scrollIntoView({block:'start'});});
    }
    function showChoice(i,pick) {
      const task=all[i], detail=task.querySelector('details');
      task.querySelector('.check').hidden=true;
      for (const radio of task.querySelectorAll('input')) {
        radio.disabled=true;
        radio.checked=Number(radio.value)===pick;
        radio.parentNode.classList.toggle('correct',Number(radio.value)===right(i));
        radio.parentNode.classList.toggle('wrong',radio.checked && pick!==right(i));
      }
      detail.querySelector('.verdict').textContent=pick===right(i)?'Верно':'Правильный ответ';
      detail.hidden=false;
      detail.open=true;
    }
    function inspect(i) {
      summary.hidden=steps.hidden=tracker.hidden=true;
      reviewDetail.hidden=false;
      all[i].hidden=false;
      showChoice(i,initial[i]!==right(i)?initial[i]:answers[i]);
      focusStep(all[i].querySelector('h2'),all[i]);
    }
    function result() {
      const first=misses(initial), left=misses(answers);
      const details=byId('result-details');
      details.replaceChildren();
      summary.querySelector('p').textContent='Верных ответов '+fraction(count-left.length,count)+
        (left.length?'. Можно ещё раз разобрать ошибки.':'. Вы прошли всю тему.');
      const grid=node('div','',details,'stat-grid');
      for(const [num,label] of [[count-first.length,'С первого раза'],[first.filter(i=>answers[i]===right(i)).length,'Исправлено'],[left.length,'Осталось ошибок']]) {
        const stat=node('div','',grid);
        node('strong',num,stat);
        node('span',label,stat);
      }
      const picture=node('button','Карточка результата',details,'action light');
      picture.type='button';
      picture.dataset.result=String(count-left.length);
      picture.dataset.total=String(count);
      picture.dataset.first=String(count-first.length);
      const issues=[...new Set([...left,...first])];
      if(issues.length) {
        node('h3','Разбор ошибок',details);
        for(const i of issues) {
          const link=node('button','',details,'mistake');
          node('span',title(i),link);
          node('small',left.includes(i)?'Посмотреть разбор →':'Исправлено · разбор →',link);
          link.onclick=()=>inspect(i);
        }
      }
      if(history.length>1) {
        node('h3','Попытки до исправления ошибок',details);
        const rows=node('ol','',details,'score-log');
        for(const item of history.slice(-8).reverse()) {
          const row=node('li',short(item.day)+' · '+fraction(item.score,count),rows);
          const gauge=node('progress','',row);
          gauge.max=count;gauge.value=item.score;gauge.setAttribute('aria-label',row.textContent);
        }
      }
      const dates=Object.values(plan).map(x=>x.day).sort();
      const num=Object.values(plan).filter(due).length;
      if(num) {
        const review=node('button','Повторить по плану · '+num,details,'action light');
        review.onclick=()=>startReview(indexes.filter(i=>due(plan[all[i].id])),'due');
      } else if(dates.length) {
        node('p','Следующее повторение '+short(dates[0])+'. Оно появится в разделе «Практика».',details,'fine');
      }
    }
    function show(focus) {
      checked=false;
      const finished=step===order.length;
      const active=all[order[step]];
      for (const task of all) task.hidden=task!==active;
      tracker.hidden=steps.hidden=false;
      reviewDetail.hidden=true;
      summary.hidden=!finished;
      next.hidden=true;
      retry.hidden=!finished || misses(answers).length===0;
      restart.hidden=!finished && (mode!=='attempt'||step===0);
      const progress=tracker.querySelector('progress');
      progress.max=order.length;progress.value=step;
      tracker.querySelector('span').textContent=finished?'Завершено':
        ({attempt:'Задание ',retry:'Работа над ошибками · ',due:'Повторение · '})[mode]+fraction(step+1,order.length);
      if(finished) {
        result();
        if(focus) focusStep(summary);
        return;
      }
      const check=active.querySelector('.check'), detail=active.querySelector('details');
      check.hidden=false;
      check.disabled=true;
      detail.open=false;
      detail.hidden=true;
      for(const radio of active.querySelectorAll('input')){
        radio.checked=radio.disabled=false;
        radio.parentNode.classList.remove('correct','wrong');
      }
      if(focus) focusStep(active.querySelector('h2'),tracker);
    }
    function startReview(ids,type) {
      if(!ids.length || answers.length!==count) return;
      order=ids;step=0;mode=type;
      event(type+'_start',topic);
      show(true);
    }
    for(const [i,task] of all.entries()){
      const check=task.querySelector('.check');
      task.onchange=()=>{check.disabled=false;};
      check.onclick=()=>{
        const selected=task.querySelector('input:checked');
        if(!selected||checked||i!==order[step]) return;
        checked=true;
        if(!answers.length) event('start',topic);
        const pick=Number(selected.value);
        answers[i]=pick;
        if(mode==='attempt')initial[i]=pick;
        if(mode==='due')plan[task.id]=schedule(plan[task.id],pick===right(i));
        if(mode==='retry' && !plan[task.id])plan[task.id]=schedule(null,false);
        if(mode==='attempt' && answers.length===count) {
          for (const j of indexes) {
            const key=all[j].id;
            plan[key]=schedule(plan[key],initial[j]===right(j));
          }
          history.push({day:dateKey(),score:count-misses(initial).length});
          if(history.length>50)history.shift();
        }
        store();
        showChoice(i,pick);
        next.hidden=false;
        next.textContent=step+1<order.length?'Следующее задание →':'Мой результат →';
        tracker.querySelector('progress').value=step+1;
        event('explanation',topic);
        if(step+1===order.length) event(mode==='attempt'?'complete':mode+'_complete',topic);
        focusStep(task.querySelector('.feedback'));
      };
    }
    next.onclick=()=>{if(checked){step++;show(true);}};
    retry.onclick=()=>startReview(misses(answers),'retry');
    byId('back-summary').onclick=()=>show(true);
    restart.onclick=()=>{
      if(answers.length<count && !confirm('Начать заново? Ответы незавершённой попытки будут удалены.'))return;
      answers=[];initial=[];order=indexes;mode='attempt';step=0;store();show(true);
    };
    byId('storage-note').textContent+=' Прогресс хранится в этом браузере. Управлять им можно в разделе «Практика».';
    const address=new URL(location.href);
    if(address.searchParams.get('review')==='due') {
      address.searchParams.delete('review');
      window.history.replaceState(null,'',address);
      const pending=indexes.filter(i=>due(plan[all[i].id]));
      if(pending.length && answers.length===count) {
        order=pending;mode='due';step=0;event('due_start',topic);
      }
    }
    show(false);
  }

  if (recall) {
    const deck = byId('deck');
    const saved = read('cards');
    const dates = read('intervals');
    const scheduleLabel = byId('schedule-label');
    byId('review-plan').addEventListener('click',e=>{
      if(e.target.closest('a[href="#repeat"]')){deck.value='due';start();}
    });
    const choices = new Set(Array.from(deck.options, o => o.value));
    const reveal = byId('reveal');
    const answer = byId('answer');
    const link = byId('original');
    const grade = byId('grade');
    const note = byId('progress-note');
    const section = recall.querySelector('.recall-body');
    const positionKey=prefix+'deck-position';
    let position={};
    try{position=JSON.parse(sessionStorage.getItem(positionKey))||{};}catch{}
    let questions, pool, current, request = 0;
    function draw(focus) {
      ++request;
      current = pool[0];
      if(!['saved','due'].includes(deck.value)){
        if(current)position[deck.value]=current.url;
        else delete position[deck.value];
        try{sessionStorage.setItem(positionKey,JSON.stringify(position));}catch{}
      }
      reveal.disabled = false;
      reveal.hidden = !current;
      grade.hidden = link.hidden = true;
      answer.replaceChildren();
      byId('remaining').textContent = current ? current.area + ' · Осталось ' + pool.length : 'Повторение';
      byId('ask').textContent = current ? current.title : deck.value === 'saved'
        ? 'Отложенных вопросов пока нет' : 'Все вопросы этой подборки пройдены';
      scheduleLabel.textContent = current ? 'Если ответ знаком, вернёмся к нему '+short(schedule(dates[current.url],true).day)+'. Если нет, повторите завтра.' :
        (deck.value==='due'?'На сегодня всё. Можно выбрать любую специальность.':'');
      if (current) {
        link.href = current.url;
        link.hidden = false;
      }
      if (focus) section.focus();
    }
    function start() {
      if (!questions) return;
      pool = questions.filter(item => deck.value === 'all' ||
        (deck.value === 'saved' ? saved[item.url] === true : deck.value === 'due' ? due(dates[item.url]) : deck.value === item.subject));
      const offset=pool.findIndex(item=>item.url===position[deck.value]);
      if(offset>0)pool=pool.slice(offset);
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
      dates[current.url]=schedule(dates[current.url],!again);
      write('intervals',dates);
      write('cards', saved);
      refresh();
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
        for (const topic of [...document.querySelectorAll('[data-topic]')].map(a => a.dataset.topic).concat('cards','intervals','visits','daily','favourite-topic'))
          localStorage.removeItem(prefix + topic);
        for (const key of Object.keys(saved)) delete saved[key];
        for (const key of Object.keys(dates)) delete dates[key];
        position={};
        refresh();
        if (questions) start();
        note.querySelector('[role="status"]').textContent = 'Прогресс удалён.';
      } catch { note.textContent = 'Браузер не дал удалить прогресс.'; }
    };
    const key = new URL(location.href).searchParams.get('area');
    if (choices.has(key)) deck.value = key;
    function syncDeck(){
      if (!questions) return;
      for (const key of Object.keys(saved)) delete saved[key];
      Object.assign(saved, read('cards'));
      for (const key of Object.keys(dates)) delete dates[key];
      Object.assign(dates,read('intervals'));
      start();
    }
    window.addEventListener('pageshow',e=>{if(e.persisted)syncDeck();});
    window.addEventListener('storage',e=>{
      if(e.key===null||[prefix+'cards',prefix+'intervals'].includes(e.key)){
        if(!e.newValue)position={};
        syncDeck();
      }
    });
    fetch(new URL('search.json', root)).then(r => r.json()).then(list => {
      questions = list.filter(item => item.kind === 'Ответ' && item.url.startsWith(root.pathname));
      start();
      recall.hidden = false;
    }).catch(() => { recall.hidden = true; });
  }
})();
