import { renderAuth } from './auth.js';
import { renderHome } from './home.js';
import { renderNewCreate } from './newcreate.js';
import { renderAlbum } from './album.js';
import { renderTrash } from './trash.js';

import * as API from './api.js';

// ===== clock (same rule as GOJA MONITOR) =====
function startClock(){
  const el = document.getElementById("clock");
  if(!el) return;

  const pad = (n)=> String(n).padStart(2,"0");
  const tick = ()=>{
    const d = new Date();
    const s = `${d.getFullYear()}.${pad(d.getMonth()+1)}.${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    el.textContent = s;
  };
  tick();
  setInterval(tick, 1000);
}
startClock();


// ===== auth state =====
// auth.js と同じキーで見る（ここがズレてたのがループ原因）
const KEY_OK = 'goja_auth_ok_v1';

// ルール：localStorage が 1 なら認証済み。
// それが無理なら API.isAuthed() があれば使う（互換）
function isAuthed(){
  try{
    if (localStorage.getItem(KEY_OK) === '1') return true;
  }catch(_){}

  try{
    if (typeof API.isAuthed === 'function') return !!API.isAuthed();
  }catch(_){}
  return false;
}

// ===== UI =====
function setDockEnabled(enabled){
  const dock = document.getElementById('dock');
  if(!dock) return;

  dock.classList.toggle('is-locked', !enabled);

  dock.querySelectorAll('button').forEach(btn=>{
    if(enabled){
      btn.removeAttribute('disabled');
      btn.style.pointerEvents = '';
      btn.style.opacity = '';
      btn.style.filter = '';
    }else{
      btn.setAttribute('disabled', 'disabled');
      btn.style.pointerEvents = 'none';
      btn.style.opacity = '0.35';
      btn.style.filter = 'grayscale(1)';
    }
  });
}

// ===== router =====
async function route(){
  const root = document.getElementById('root');
  if(!root) return;

  const raw = (location.hash || '').trim();
  const hash = raw ? (raw.startsWith('#') ? raw : ('#' + raw)) : '';

  // 未認証は常にAUTHへ（直打ち/ボタン/戻る全部塞ぐ）
  if(!isAuthed()){
    setDockEnabled(false);
    if(hash !== '#auth'){
      history.replaceState(null, '', '#auth');
    }
    await renderAuth(root);
    return;
  }

  // 認証済み
  setDockEnabled(true);

  if(hash === '#auth' || hash === ''){
    history.replaceState(null, '', '#home');
    await renderHome(root);
    return;
  }

  if(hash === '#home'){
    await renderHome(root);
    return;
  }
  if(hash === '#new'){
    await renderNewCreate(root);
    return;
  }
  if(hash.startsWith('#album:')){
    const albumId = hash.slice('#album:'.length);
    await renderAlbum(root, albumId);
    return;
  }
  if(hash === '#trash'){
    await renderTrash(root);
    return;
  }

  // unknown -> home
  history.replaceState(null, '', '#home');
  await renderHome(root);
}

// ===== dock binding =====
function bindDock(){
  const dock = document.getElementById('dock');
  if(!dock) return;

  dock.querySelectorAll('[data-go]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      // 未認証は無反応（routeが#authに固定する）
      if(!isAuthed()){
        history.replaceState(null, '', '#auth');
        route();
        return;
      }
      const go = btn.getAttribute('data-go') || '#home';
      location.hash = go;
    });
  });
}

window.addEventListener('hashchange', ()=>{ route(); });

bindDock();
route();
