"use strict";
(() => {
  // This local bridge has no transport. Never forward raw event details, URLs or answers.
  const installed = Symbol.for('meducation.practice.acquisition');
  if (document[installed]) return;
  document[installed] = true;

  const topics = new Set(['otoscopy','colposcopy','hysteroscopy','spirometry','gynendo',
                          'ctg','dermoscopy','ecg','tympanometry','gynus']);
  const channels = new Set(['share','qr','feed','calendar','teacher','mail','partner',
                            'vk','lecture','clinic','search','tilda','daily','card','yandex','google','github','other']);
  const actions = new Set(['start','explanation','complete','case_complete','course_click',
                           'retry_start','retry_complete','due_start','due_complete',
                           'share','copy','qr','card','teacher','daily','subscribe','result']);
  const session = document.getElementById('session');
  const single = document.getElementById('single');
  const page = session ? 'practice' : single ? 'case' : 'catalog';
  const topic = session?.dataset.lesson || (single && document.querySelector('article.lesson[data-topic]')?.dataset.topic);
  if (page !== 'catalog' && !topics.has(topic)) return;

  const params = new URL(location.href).searchParams;
  function channel() {
    const key = 'meducation.practice.v1.via';
    const tags = params.getAll('via');
    let via = tags.length === 1 && channels.has(tags[0]) ? tags[0] : '';
    let ref;
    try { ref = new URL(document.referrer); } catch {}
    const internal = ref?.origin === location.origin && ref.pathname.startsWith('/open-library/');
    if (!tags.length && ['https://www.mymeducation.ru','https://mymeducation.ru'].includes(ref?.origin))
      via = 'tilda';
    if(!tags.length && !via && ref && !internal){
      const host=ref.hostname;
      if(/(^|\.)yandex\.(ru|com|kz|by)$/.test(host)||host==='ya.ru')via='yandex';
      else if(/(^|\.)google\.(ru|com|kz|by|de|co\.uk)$/.test(host))via='google';
      else if(host==='github.com')via='github';
      else if(/(^|\.)vk\.(com|ru)$/.test(host))via='vk';
      else via='other';
    }
    try {
      // Keep the original channel when following the daily prompt inside the library.
      if ((internal || (!ref && globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type==='reload'))
          && (!tags.length || via === 'daily')) {
        const saved = sessionStorage.getItem(key);
        if (channels.has(saved)) via = saved;
      }
      if (via) sessionStorage.setItem(key, via);
      else sessionStorage.removeItem(key);
    } catch {}
    return via || 'unknown';
  }
  const via = channel();
  // #daily redirects to a standalone task. Count only the actual destination.
  if (session && location.hash === '#daily' && navigator.onLine !== false) return;

  function emit(name, subject) {
    const detail = Object.freeze({name, topic:subject, via, page});
    document.dispatchEvent(new CustomEvent('medu_acquisition', {detail}));
  }
  document.addEventListener('medu_practice', event => {
    const {name, topic:subject} = event.detail || {};
    if (!actions.has(name) || !topics.has(subject) || (topic && subject !== topic)) return;
    emit(name, subject);
  });
  emit('open', topic || 'all');
  if (!topic) return;

  // Same local calendar as the study plan. A return is the first later day on this browser.
  try {
    const key = 'meducation.practice.v1.visits';
    const now = new Date();
    const today = [now.getFullYear(), now.getMonth()+1, now.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
    const visits = {};
    let raw;
    try { raw = JSON.parse(localStorage.getItem(key)); } catch {}
    for (const id of topics) {
      if (typeof raw?.[id] === 'string' && /^\d{4}-\d\d-\d\d$/.test(raw[id])) visits[id] = raw[id];
    }
    const previous = visits[topic];
    if (previous !== today) {
      visits[topic] = today;
      localStorage.setItem(key, JSON.stringify(visits));
      if (previous && previous < today) emit('return_visit', topic);
    }
  } catch {}

  const contents = ['practice-' + topic];
  if (topic === 'colposcopy') contents.push('practice-colposcopy-lecture');
  for (const link of document.querySelectorAll('a[data-course]')) {
    if (link.dataset.course !== topic) continue;
    let dest;
    try { dest = new URL(link.href); } catch { continue; }
    const tags = dest.searchParams;
    if (dest.origin !== 'https://www.mymeducation.ru' || dest.username || dest.password ||
        tags.get('utm_source') !== 'meducation_library' || tags.get('utm_medium') !== 'referral' ||
        tags.get('utm_campaign') !== 'education' || !contents.includes(tags.get('utm_content')) ||
        ['utm_source','utm_medium','utm_campaign','utm_content'].some(k => tags.getAll(k).length !== 1)) continue;
    link.referrerPolicy = 'origin';
    // Atlas experiment assigns its own utm_term on Tilda. Keep its variant intact.
    const experiment = topic === 'otoscopy' && ['a','b'].includes(params.get('medu_variant'));
    if (via !== 'unknown' && !experiment && !tags.has('utm_term')) {
      tags.set('utm_term', 'via-' + via);
      link.href = dest.href;
    }
    // Full practice already has its own click listener in practice.js.
    if (single && !session) link.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('medu_practice', {detail:{name:'course_click', topic}}));
    });
  }
})();
