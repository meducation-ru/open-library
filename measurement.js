"use strict";
(() => {
  const key='meducation.library.measurement.v1';
  const endpoint='https://meduwiki.ru/dash/library/event';
  const choice=document.getElementById('privacy-choice');
  const manage=document.getElementById('privacy-manage');
  if(!choice || !manage || document.documentElement.dataset.meduMeasure)return;
  document.documentElement.dataset.meduMeasure='on';
  const note=choice.querySelector('[role=status]');
  const accept=document.getElementById('privacy-allow');
  const decline=document.getElementById('privacy-decline');
  const privacy=navigator.globalPrivacyControl===true || navigator.doNotTrack==='1';
  const random=bytes=>Array.from(crypto.getRandomValues(new Uint8Array(bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  const stored=()=>{try{return localStorage.getItem(key);}catch{return 'off';}};
  const topics=new Set('all otoscopy colposcopy hysteroscopy spirometry gynendo ctg dermoscopy ecg tympanometry gynus'.split(' '));
  const actions=new Set('start explanation complete case_complete retry_start retry_complete due_start due_complete share copy qr card teacher daily subscribe result'.split(' '));
  const channels=new Set('share qr feed calendar teacher mail partner vk lecture clinic search tilda daily card yandex google github other unknown'.split(' '));
  const valid=id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
  const visitor=()=>{const value=stored();return !privacy && valid(value)?value:null;};

  // The games issue a fresh, random handoff on each click. Never expose it as
  // a referrer, copy it to a course URL or persist it without library consent.
  const handoffKey='meducation.play.handoff.v1';
  let handoff=null;
  const token=/^#medu-play=([a-f0-9]{24})$/.exec(location.hash);
  if(token){
    try{history.replaceState(history.state,'',location.pathname+location.search);}catch{}
    if(!privacy && stored()!=='off')handoff={code:token[1],until:Date.now()+7200000};
  }
  function clearHandoff(){
    handoff=null;
    try{sessionStorage.removeItem(handoffKey);}catch{}
  }
  try{
    const from=document.referrer&&new URL(document.referrer);
    const internal=from && from.origin===location.origin && from.pathname.startsWith('/open-library/');
    if(!token && visitor() && internal){
      const prev=JSON.parse(sessionStorage.getItem(handoffKey));
      if(prev && /^[a-f0-9]{24}$/.test(prev.code) && prev.until>Date.now())handoff=prev;
    }
    sessionStorage.removeItem(handoffKey);
  }catch{}
  const session=document.getElementById('session');
  const single=document.getElementById('single');
  if(session && location.hash==='#daily' && navigator.onLine!==false)return;
  const dataTopic=document.querySelector('article.lesson[data-topic]')?.dataset.topic;
  let topic=topics.has(dataTopic)?dataTopic:'all';
  const page=single?'case':session?'practice':location.pathname.includes('/practice/')?'catalog':'library';
  let via='unknown';
  let opened=null;
  let disabled=false;
  const post=async data=>{
    try {
      const res=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
        referrerPolicy:'no-referrer',keepalive:true,redirect:'error',body:JSON.stringify(data),
        headers:{'Content-Type':'text/plain;charset=UTF-8'}});
      return res.status===204;
    } catch {return false;}
  };
  const track=(name,ticket)=>{
    const id=visitor();
    if(disabled || !id || navigator.onLine===false || document.prerendering)return;
    const data={id,eid:random(16),name,via,topic,page};
    if(ticket)data.ticket=ticket;
    if(handoff && Date.now()<handoff.until && (name==='open'||name==='course_click')){
      data.bridge=handoff.code;
      try{sessionStorage.setItem(handoffKey,JSON.stringify(handoff));}catch{}
    }
    void post(data);
  };
  const open=()=>{
    const id=visitor();
    if(!id || opened===id || document.prerendering || navigator.onLine===false)return;
    opened=id;track('open');
  };
  // The bridge validates channels for all pages. This script alone owns network requests.
  document.addEventListener('medu_acquisition',e=>{
    const detail=e.detail||{};
    if(detail.name==='open' && channels.has(detail.via)){
      via=detail.via;
      open();
    } else if(actions.has(detail.name) && detail.topic===topic)track(detail.name);
  });
  window.addEventListener('online',open);
  document.addEventListener('prerenderingchange',open);
  window.addEventListener('pageshow',e=>{if(e.persisted){opened=null;open();sync(false);}});
  function sync(expand) {
    const saved=stored();
    const active=visitor();
    manage.hidden=false;
    choice.hidden=!(expand||(!privacy && !saved));
    if(!expand)note.textContent='';
    accept.hidden=privacy||!!active||saved?.startsWith('remove:');
    decline.textContent=active?'Отключить и удалить посещения':'Без аналитики';
    if(saved?.startsWith('remove:')){
      note.textContent='Сбор выключен. Удаление истории пока не подтверждено.';
      decline.textContent='Повторить удаление';
    } else if(privacy)note.textContent='Аналитика отключена в настройках браузера.';
    else if(active)note.textContent='Вы разрешили аналитику в этом браузере.';
    else if(saved==='off')note.textContent='Сбор статистики отключён.';
  }
  sync(false);
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){if(!visitor())clearHandoff();sync(false);}});
  manage.onclick=()=>{
    sync(true);choice.scrollIntoView({block:'center'});choice.focus({preventScroll:true});
  };
  accept.onclick=()=>{
    if(privacy)return;
    try{
      if(!visitor())localStorage.setItem(key,random(16));
      if(!visitor())throw Error();
    }catch{note.textContent='Браузер не сохранил настройку. Аналитика останется выключенной.';return;}
    disabled=false;sync(false);open();
  };
  decline.onclick=async()=>{
    const id=stored()?.replace(/^remove:/,'');
    disabled=true;clearHandoff();
    try{localStorage.setItem(key,valid(id)?'remove:'+id:'off');}catch{}
    opened=null;
    if(valid(id)){
      accept.hidden=true;decline.disabled=true;
      note.textContent='Отключаем аналитику и удаляем историю посещений…';
      const done=await post({id,name:'forget'});
      decline.disabled=false;
      if(!done){
        try{localStorage.setItem(key,'remove:'+id);}catch{}
        note.textContent='Сбор выключен. Удаление истории не подтверждено. Проверьте связь и повторите удаление в настройках.';
        decline.textContent='Повторить удаление';return;
      }
      try{localStorage.setItem(key,'off');}catch{}
    }
    choice.hidden=true;
    manage.textContent='Настройки аналитики';
  };
  const retry=async()=>{
    const value=stored();
    if(value?.startsWith('remove:') && valid(value.slice(7)) && navigator.onLine!==false){
      if(await post({id:value.slice(7),name:'forget'}) && stored()===value){
        try{localStorage.setItem(key,'off');}catch{}
        return;
      }
      note.textContent='Статистика отключена. Удаление истории пока не подтверждено. При следующем подключении повторим запрос.';
    }
  };
  window.addEventListener('online',retry);
  void retry();

  function outgoing(event){
    if(disabled || !visitor() || event.defaultPrevented || event.button>1 || navigator.onLine===false)return;
    const link=event.target.closest?.('a[href]');
    if(!link)return;
    const url=new URL(link.href),params=url.searchParams;
    if(url.origin!=='https://www.mymeducation.ru' || url.username || url.password)return;
    if(!url.search && !link.closest('footer') && url.pathname!=='/'){
      params.set('utm_source','meducation_library');
      params.set('utm_medium','referral');
      params.set('utm_campaign','education');
      params.set('utm_content','library-'+page);
    }
    if(params.get('utm_source')!=='meducation_library'||params.get('utm_medium')!=='referral'||
       params.get('utm_campaign')!=='education'||!params.get('utm_content')||
       ['utm_source','utm_medium','utm_campaign','utm_content'].some(k=>params.getAll(k).length!==1)||
       params.getAll('utm_term').length>1 || params.has('medu_variant') ||
       (params.has('utm_term') && params.get('utm_term')!=='via-'+via))return;
    const ticket=random(12);
    const original=link.href;
    params.set('utm_term','via-'+via+'-l1-'+ticket);
    link.href=url.href;
    link.referrerPolicy='no-referrer';
    track('course_click',ticket);
    // The permanent URL in the document must never retain a previous ticket.
    setTimeout(()=>{if(link.href===url.href)link.href=original;},0);
  }
  document.addEventListener('click',outgoing);
  document.addEventListener('auxclick',outgoing);
})();
