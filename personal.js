"use strict";
(()=>{
  const base=new URL('./',document.currentScript.src);
  const id=name=>document.getElementById(name);
  const toggle=id('menu-toggle'), sections=id('sections');
  sections.classList.add('compact');
  toggle.hidden=false;
  function menu(open){
    sections.classList.toggle('compact',!open);
    toggle.textContent=open?'Свернуть':'Все разделы';
    toggle.setAttribute('aria-expanded',String(open));
  }
  toggle.onclick=()=>menu(sections.classList.contains('compact'));
  sections.onkeydown=e=>{if(e.key==='Escape'){menu(false);toggle.focus();}};
  sections.addEventListener('click',e=>{if(e.target.closest('a'))menu(false);});
  const key='meducation.library.saved.v1';
  const cachePrefix='meducation.library.copy.';
  const current=document.querySelector('link[rel=canonical]').getAttribute('href');
  const here=new URL(current).pathname;
  const cacheName=(path,stamp)=>cachePrefix+path+'@'+stamp;
  const valid=path=>typeof path==='string' && /^\/open-library\/(?:[a-z0-9-]+\/)+$/.test(path);
  const read=()=>{
    try{
      const items=JSON.parse(localStorage.getItem(key)||'[]');
      return items.filter(row=>row&&valid(row.path)&&typeof row.title==='string'&&Number.isSafeInteger(row.at));
    }catch{return [];}
  };
  function write(items){
    try{localStorage.setItem(key,JSON.stringify(items));return true;}
    catch{return false;}
  }
  const fav=id('favourite'), list=id('saved-items'), message=id('save-note')||id('saved-note');
  let reg;
  if('serviceWorker' in navigator && isSecureContext){
    reg=navigator.serviceWorker.register(new URL('sw.js',base),{scope:base.href,updateViaCache:'none'})
      .then(()=>navigator.serviceWorker.ready).catch(()=>null);
  }
  function say(value){if(message)message.textContent=value;}
  function status(){
    const alert=id('connection');
    alert.hidden=navigator.onLine;
    const copy=read().find(x=>x.path===here);
    alert.textContent='Без подключения к сети. Открываются сохранённые материалы. Внешние ссылки требуют интернета.'+
      (copy?.offline?' Копия от '+new Date(copy.at).toLocaleDateString('ru-RU')+'. Сверьте актуальную версию после подключения.':'');
  }
  async function cachePage(row){
    if(!reg || !('caches' in window) || !navigator.onLine) return false;
    const ready=await Promise.race([reg,new Promise(resolve=>setTimeout(()=>resolve(null),10000))]);
    if(!ready) return false;
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timeout=setTimeout(()=>{channel.port1.close();reject(Error());},90000);
      channel.port1.onmessage=e=>{
        clearTimeout(timeout);channel.port1.close();
        if(e.data===true)resolve(true);else reject(Error());
      };
      ready.active.postMessage({action:'save',path:row.path,at:row.at},[channel.port2]);
    });
  }
  async function discard(row){
    if(!row || !('caches' in window))return;
    try{await caches.delete(cacheName(row.path,row.at));}catch{}
  }
  async function remove(row){
    if(!write(read().filter(x=>x.path!==row.path))){say('Браузер не даёт изменить избранное.');return;}
    await discard(row);
    say('Убрано из избранного на этом устройстве.');
    render();
  }
  async function save(){
    const old=read().find(x=>x.path===here);
    const row={path:here,title:document.querySelector('article h1').textContent,at:Date.now(),offline:false};
    fav.disabled=id('update-copy').disabled=true;
    say('Сохраняем страницу и иллюстрации…');
    try{row.offline=await cachePage(row);}catch{await discard(row);}
    if(old?.offline && !row.offline) say('Не удалось обновить копию. Предыдущая версия сохранена.');
    else if(write([row,...read().filter(x=>x.path!==here)])){
      await discard(old);
      say(row.offline?'Сохранено для чтения без интернета.':'В избранном. Для загрузки копии проверьте подключение и доступ к памяти браузера.');
    }else{
      await discard(row);
      say('Браузер не разрешил сохранить материал. Проверьте настройки хранилища.');
    }
    fav.disabled=id('update-copy').disabled=false;
    render();
  }
  function render(){
    const items=read();
    const counter=id('saved-count');
    if(counter)counter.textContent=items.length?' · '+items.length:'';
    if(fav){
      const currentRow=items.find(x=>x.path===here);
      fav.textContent=currentRow?'★ В избранном':'☆ В избранное';
      fav.setAttribute('aria-pressed',String(!!currentRow));
      fav.onclick=()=>currentRow?remove(currentRow):save();
      const update=id('update-copy');
      update.hidden=!currentRow;
      update.textContent=currentRow?.offline?'Обновить копию':'Скачать для чтения без сети';
      update.onclick=save;
    }
    if(!list)return;
    list.replaceChildren();
    if(!items.length)list.textContent='На странице тренажёра, ответа или памятки нажмите «В избранное». Страница и её иллюстрации сохранятся в этом браузере.';
    for(const item of items){
      const line=document.createElement('div'), link=document.createElement('a'), info=document.createElement('small'), drop=document.createElement('button');
      link.href=item.path;link.textContent=item.title;
      info.textContent=item.offline?'Копия от '+new Date(item.at).toLocaleDateString('ru-RU')+' · без интернета':'Только ссылка';
      link.append(info);
      drop.textContent='Убрать';
      drop.setAttribute('aria-label','Убрать из избранного · '+item.title);
      drop.onclick=()=>remove(item);
      line.append(link,drop);list.append(line);
      if(item.offline && 'caches' in window) caches.match(new URL(item.path,base).href,{cacheName:cacheName(item.path,item.at)}).then(ok=>{
        if(!ok)info.textContent='Только ссылка · загрузите копию заново';
      }).catch(()=>{});
    }
  }
  render();status();
  window.addEventListener('pageshow',()=>{render();status();});
  window.addEventListener('storage',render);
  window.addEventListener('online',status);
  window.addEventListener('offline',status);
  const install=id('install');
  if(install){
    const info=id('phone');
    if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)info.hidden=true;
    window.addEventListener('beforeinstallprompt',e=>{
      e.preventDefault();install.hidden=false;
      install.onclick=async()=>{install.hidden=true;await e.prompt();};
    });
    window.addEventListener('appinstalled',()=>{info.hidden=true;});
  }
})();
