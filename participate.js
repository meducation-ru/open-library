"use strict";
(() => {
  const $ = (selector, parent=document) => parent.querySelector(selector);
  const prefix = 'meducation.practice.v1.';
  const root = new URL('./', document.currentScript.src);
  const article = $('article.lesson');
  const topic = article?.dataset.topic;
  const single = $('#single');
  const tasks = Array.from(document.querySelectorAll('.task'));
  const event = (name, subject=topic) => document.dispatchEvent(
    new CustomEvent('medu_practice',{detail:{name,topic:subject}}));
  const today = () => {
    const d=new Date();
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  };
  function read(key) {
    try { return JSON.parse(localStorage.getItem(prefix+key)); } catch { return null; }
  }
  function write(key,value) {
    try { localStorage.setItem(prefix+key,JSON.stringify(value)); } catch {}
  }
  function make(parent,tag,label,style) {
    const el=document.createElement(tag);
    if (style) el.className=style;
    if (label) el.textContent=label;
    parent.append(el);
    return el;
  }
  const chooser=$('#today-topic');
  if(chooser) {
    const preferred=read('favourite-topic');
    if(Array.from(chooser.options).some(o=>o.value===preferred)) chooser.value=preferred;
    function choose(){
      const key=chooser.value;
      const link=$('#today-link');
      link.href=new URL('practice/'+key+'/#daily',root);
      link.textContent=read('daily')?.[key]===today()?'Повторить →':'Решить →';
    }
    choose();
    chooser.onchange=()=>{write('favourite-topic',chooser.value);choose();};
    window.addEventListener('pageshow',choose);
    window.addEventListener('storage',choose);
    $('#today').hidden=false;
  }
  if(!topic || !tasks.length) return;
  const name=$('h1',article).textContent;
  const caseUrl=task=>new URL($('[data-case-link]',task).getAttribute('href'),root);
  const address=task=>{
    const link=caseUrl(task);
    link.searchParams.set('via','share');
    return link.href;
  };
  async function copy(value,button) {
    try {
      await navigator.clipboard.writeText(value);
      const status=$('[role=status]',button.parentNode) || make(button.parentNode,'span','','fine');
      status.setAttribute('role','status');
      status.textContent='Ссылка скопирована';
      setTimeout(()=>status.textContent='',3000);
      return true;
    } catch {
      window.prompt('Скопируйте ссылку',value);
      return false;
    }
  }
  function popup(title,style){
    const dialog=make(document.body,'dialog','','practice-popup '+style);
    dialog.setAttribute('aria-label',title);
    const bar=make(dialog,'div','','popup-head');
    make(bar,'strong',title);
    const exit=make(bar,'button','Закрыть ×','popup-close');
    exit.onclick=()=>dialog.close();
    const body=make(dialog,'div','','popup-body');
    dialog.onclose=()=>{dialog.remove();document.body.classList.remove('presenting');};
    dialog.showModal();
    document.body.classList.add('presenting');
    return {dialog,body};
  }
  function poster(task,link){
    const {body}=popup('Задание для коллеги','qr-popup');
    const img=make(body,'img');
    img.src=link.href;
    img.alt='QR-код со ссылкой на задание';
    make(body,'p',$('legend',task).textContent);
    const save=make(body,'a','Скачать QR-код ↓','action');
    save.href=link.href;
    save.download='meducation-'+task.id+'-qr.png';
    make(body,'p','Откроется только вопрос. Ваш ответ и результат останутся у вас.','fine');
    img.onerror=()=>{img.hidden=save.hidden=true;make(body,'p','Для загрузки QR-кода нужен интернет.');};
  }
  for(const task of tasks){
    const send=$('[data-send]',task), copyButton=$('[data-case-copy]',task);
    const qr=$('[data-qr]',task);
    if(single) $('[data-classroom]').hidden=false;
    send.hidden=!navigator.share;
    send.onclick=async()=>{
      try {
        await navigator.share({title:document.title,text:$('legend',task).textContent,url:address(task)});
        event('share');
      } catch(error) {
        if(error.name!=='AbortError' && await copy(address(task),copyButton)) event('copy');
      }
    };
    copyButton.hidden=false;
    if(send.hidden)copyButton.textContent='Скопировать задание для коллеги';
    copyButton.onclick=async()=>{if(await copy(address(task),copyButton))event('copy');};
    qr.onclick=e=>{
      event('qr');
      if(!e.ctrlKey && !e.metaKey && typeof HTMLDialogElement!=='undefined'){
        e.preventDefault();poster(task,qr);
      }
    };
    $('[data-card]',task).onclick=()=>event('card');
  }
  for(const button of document.querySelectorAll('[data-copy-url]')){
    button.hidden=false;
    button.onclick=async()=>{if(await copy(button.dataset.copyUrl,button))event('subscribe');};
  }
  for(const link of document.querySelectorAll('.follow a')) link.onclick=()=>event('subscribe');
  function follow(){
    if(location.hash==='#follow'){
      $('.follow').open=true;
      $('#follow').scrollIntoView();
    }
  }
  follow();
  window.addEventListener('hashchange',follow);

  // A standalone case is a separate, unscored exercise. Never read or rewrite a full attempt.
  if(single){
    const task=tasks[0],check=$('.check',task),details=$('details',task);
    const radios=Array.from(task.querySelectorAll('input'));
    const correct=Number(task.dataset.correct);
    const daily=location.hash==='#today';
    if(daily) {
      const banner=make($('.single-nav'),'strong','Задание дня','day-badge');
      $('.single-nav').prepend(banner);
      event('daily');
    }
    $('#share').hidden=true;
    const reset=()=>{
      check.disabled=true;
      check.hidden=false;
      details.open=false;
      details.hidden=true;
      for(const radio of radios){
        radio.checked=radio.disabled=false;
        radio.parentNode.classList.remove('correct','wrong');
      }
    };
    reset();
    task.onchange=()=>{check.disabled=false;};
    check.onclick=()=>{
      const selected=radios.find(r=>r.checked);
      if(!selected || check.hidden)return;
      event('start');
      check.hidden=true;
      const success=Number(selected.value)===correct;
      for(const radio of radios){
        radio.disabled=true;
        radio.parentNode.classList.toggle('correct',Number(radio.value)===correct);
        radio.parentNode.classList.toggle('wrong',radio===selected && !success);
      }
      $('.verdict',details).textContent=success?'Верно':'Правильный ответ';
      details.hidden=false;details.open=true;
      if(daily) {
        const days=read('daily');
        write('daily',{...days,[topic]:today()});
        write('favourite-topic',topic);
        $('.day-badge').textContent='Задание дня пройдено';
      }
      event('explanation');
      event('case_complete');
      $('.feedback',details).focus();
    };
    return;
  }
  const daily=$('#daily');
  const lesson=$('#session');
  if(!lesson)return;
  $('#share').textContent='Ссылка на тему';
  $('.lesson-actions').hidden=false;
  function openDaily(){
    // A calendar day, not elapsed local hours. Rotate through every case before repeating.
    const target=caseUrl(tasks[today()%tasks.length]);
    const from=new URL(location.href).searchParams.get('via');
    target.searchParams.set('via',from==='calendar'?'calendar':'daily');
    target.hash='today';
    if(navigator.onLine===false){
      daily.textContent='Для задания дня нужен интернет';
      return;
    }
    location.replace(target.href);
  }
  function present(index){
    if($('dialog[open]'))return;
    event('teacher');
    const {dialog,body}=popup(name,'lecture-screen');
    const toolbar=make(body,'div','','lecture-toolbar');
    const back=make(toolbar,'button','← Назад','action light');
    const select=make(toolbar,'select');
    select.setAttribute('aria-label','Выберите задание');
    tasks.forEach((task,i)=>{
      make(select,'option',(i+1)+'. '+$('h2',task).lastChild.textContent).value=i;
    });
    const next=make(toolbar,'button','Далее →','action light');
    const stage=make(body,'div','','lecture-stage');
    const side=make(stage,'aside');
    const qr=make(side,'img');
    qr.alt='QR-код задания для группы';
    make(side,'strong','Решите на телефоне');
    make(side,'p','Ответы остаются на устройствах участников.','fine');
    const copyLink=make(side,'button','Скопировать ссылку','practice-link');
    const view=make(stage,'div','','projector');
    const toggle=make(toolbar,'button','Показать разбор','action');
    const full=make(toolbar,'button','На весь экран','practice-link');
    // The inner stage can enter fullscreen. A modal dialog cannot.
    full.hidden=!document.fullscreenEnabled || !body.requestFullscreen;
    full.onclick=async()=>{
      try {
        if(document.fullscreenElement) await document.exitFullscreen();
        else await body.requestFullscreen();
      } catch {full.hidden=true;}
    };
    body.onfullscreenchange=()=>{full.textContent=document.fullscreenElement?'Свернуть':'На весь экран';};
    function show(i){
      if(!tasks[i])return;
      index=i;
      select.value=i;
      back.disabled=i===0;
      next.disabled=i===tasks.length-1;
      const task=tasks[i];
      qr.src=$('[data-qr]',task).href;
      copyLink.onclick=async()=>{
        const url=caseUrl(task);
        url.searchParams.set('via','teacher');
        if(await copy(url.href,copyLink))event('copy');
      };
      view.replaceChildren();
      make(view,'h2',$('legend',task).textContent);
      const group=make(view,'div','','lecture-question');
      const figure=$('figure',task);
      if(figure)group.append(figure.cloneNode(true));
      const options=make(group,'ol');
      for(const el of task.querySelectorAll('label span'))make(options,'li',el.textContent);
      const review=$('.feedback',task).cloneNode(true);
      $('.verdict',review).textContent='Правильный ответ';
      review.hidden=true;
      view.append(review);
      toggle.textContent='Показать разбор';
      toggle.onclick=()=>{
        review.hidden=!review.hidden;
        toggle.textContent=review.hidden?'Показать разбор':'Скрыть разбор';
        options.children[Number(task.dataset.correct)].classList.toggle('chosen',!review.hidden);
        if(!review.hidden)review.scrollIntoView({block:'nearest'});
      };
      body.scrollTop=dialog.scrollTop=0;
    }
    back.onclick=()=>show(index-1);
    next.onclick=()=>show(index+1);
    select.onchange=()=>show(Number(select.value));
    body.onkeydown=e=>{
      if(e.target===select || e.altKey || e.ctrlKey || e.metaKey)return;
      if(e.key==='ArrowRight')show(index+1);
      if(e.key==='ArrowLeft')show(index-1);
    };
    show(index);
  }
  function route(){
    const hash=location.hash;
    if(hash==='#daily')openDaily();
    if(hash==='#teach' || hash.startsWith('#teach-')){
      const i=hash==='#teach'?0:tasks.findIndex(t=>t.id===hash.slice(7));
      if(i>=0){
        const clean=new URL(location.href);clean.hash='';
        history.replaceState(null,'',clean);
        present(i);
      }
    }
  }
  $('#teach').onclick=()=>present(Math.max(0,tasks.findIndex(t=>!t.hidden)));
  window.addEventListener('hashchange',route);
  route();
  document.addEventListener('click',e=>{
    const result=e.target.closest('[data-result]');
    if(result) resultCard(result.dataset);
  });
  // The image is built on this device only after an explicit click. No answer, name or ID.
  function resultCard({result,total,first}){
    const {body}=popup('Карточка результата','score-preview');
    const canvas=make(body,'canvas');
    canvas.width=1200;canvas.height=630;
    canvas.setAttribute('aria-label',name+', верно '+result+' из '+total+', с первого раза '+first);
    const c=canvas.getContext('2d');
    c.fillStyle='#fff3f8';c.fillRect(0,0,1200,630);
    c.fillStyle='#c60065';c.fillRect(0,0,18,630);
    c.font='bold 34px Arial';c.fillText('Медюкейшн  /  Практика для врачей',70,88);
    c.fillStyle='#262429';c.font='bold 56px Arial';c.fillText(name,70,200,1060);
    c.fillStyle='#c60065';c.font='bold 118px Arial';c.fillText(result+' из '+total,66,354);
    c.fillStyle='#262429';c.font='38px Arial';c.fillText('Верных ответов с первой попытки: '+first,70,430);
    c.font='30px Arial';c.fillText('meducation-ru.github.io/open-library/practice/'+topic+'/',70,555,1060);
    make(body,'p','На изображении виден ваш результат. Поделитесь им, если хотите. Это учебная самопроверка.','fine');
    const actions=make(body,'div','','row');
    const fileName='meducation-'+topic+'-result.png';
    const save=make(actions,'a','Скачать PNG ↓','action');
    save.download=fileName;
    save.href=canvas.toDataURL('image/png');
    save.onclick=()=>event('result');
    const challenge=make(actions,'button','Скопировать ссылку на тренажёр','action light');
    const url=new URL('practice/'+topic+'/?via=card',root).href;
    challenge.onclick=async()=>{if(await copy(url,challenge))event('copy');};
    if(navigator.canShare && navigator.share)canvas.toBlob(blob=>{
      if(!blob)return;
      const file=new File([blob],fileName,{type:'image/png'});
      if(!navigator.canShare({files:[file]}))return;
      const send=make(actions,'button','Поделиться результатом','action light');
      send.onclick=async()=>{
        try{await navigator.share({files:[file],url});event('result');}
        catch(e){if(e.name!=='AbortError')make(body,'p','Скачайте изображение и отправьте его вручную.','fine');}
      };
    });
  }
})();
