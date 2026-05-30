import * as API from './api.js';
import { escapeHtml, escapeAttr } from './util.js';
import { initMapPins } from './map_pins.js';

export async function renderHome(root){
  root.innerHTML = `
    <div class="sectionTitle">HOME</div>

    <!-- MAP -->
    <div class="card mapCard" style="margin-bottom:14px;">
      <div class="frame"></div>
      <div class="mapWrap">
        <div id="map"></div>
      </div>
    </div>

    <!-- ALBUMS -->
    <div class="card" style="margin-bottom:14px;">
      <div class="frame"></div>
      <div class="pad">
        <div class="row" style="justify-content:space-between;align-items:flex-end;">
          <div>
            <div style="font-weight:900;letter-spacing:.08em;font-size:18px;">アルバム</div>
            <div style="margin-top:6px;color:rgba(220,220,220,.65);font-size:12px;line-height:1.5;">
              既存のアルバム
            </div>
          </div>

          <div class="meta" id="albumCount"
            style="font-family:Orbitron,system-ui,sans-serif;letter-spacing:.22em;font-size:11px;color:rgba(220,220,220,.55);">
            ---
          </div>
        </div>

        <!-- BIG NEW BUTTON (center) -->
        <div style="margin-top:12px;">
          <button class="btn primary" id="goNew" type="button"
            style="width:100%;padding:14px 14px;font-size:16px;">
            新規アルバム作成
          </button>
        </div>

        <div class="hr" style="margin:14px 0;"></div>

        <div id="albumList" class="albumList"></div>
        <div id="homeErr" style="margin-top:10px;color:rgba(240,60,60,.85);display:none;"></div>
      </div>
    </div>
  `;

  // 新規作成（#new は app.js の router に合わせる）
  root.querySelector('#goNew').addEventListener('click', ()=>{
    location.hash = '#new';
  });

  // ===== MAP init (Leaflet) =====
  initMap();

  const listEl = root.querySelector('#albumList');
  const errEl  = root.querySelector('#homeErr');
  const countEl = root.querySelector('#albumCount');

  // ===== load albums =====
  let j;
  try{
    if (typeof API.apiClient?.listAlbums === 'function') {
      j = await API.apiClient.listAlbums();
    } else if (typeof API.api === 'function') {
      j = await API.api('/api/albums');
    } else {
      const r = await fetch(API.apiUrl('/api/albums'), { cache:'no-store' });
      if(!r.ok) throw new Error('HTTP ' + r.status);
      j = await r.json();
    }
  }catch(e){
    errEl.style.display = 'block';
    errEl.textContent = `/api/albums 失敗：${e.message}`;
    listEl.innerHTML = '';
    if(countEl) countEl.textContent = 'ERR';
    return;
  }

  const albums = (j && j.albums) ? j.albums : [];
  if(countEl) countEl.textContent = `${albums.length} ALBUMS`;

  if(albums.length === 0){
    listEl.innerHTML = `<div style="color:rgba(220,220,220,.6);">アルバムなし</div>`;
    return;
  }

  // ===== render =====
  // 行：左=開くボタン（大） / 右=削除（小）
  listEl.innerHTML = albums.map(a=>{
    const id = a.id || '';
    const name = a.name || '(no name)';
    const items = (typeof a.items === 'number') ? a.items : (a.items || 0);

    return `
      <div class="row" style="gap:10px;align-items:stretch;">
        <button class="btn albumRow" type="button"
          data-album-id="${escapeAttr(id)}"
          style="flex:1;min-width:0;text-align:left;position:relative;">
          <div class="albumRowInner">
            <div class="name">${escapeHtml(name)}</div>
            <div class="meta">${escapeHtml(String(items))} ITEMS</div>
          </div>
        </button>

        <button class="btn danger albumDelBtn"
          type="button"
          data-del-album-id="${escapeAttr(id)}"
          style="flex:0 0 auto;">
          削除
        </button>
      </div>
    `;
  }).join('');

  // ===== bind open =====
  listEl.querySelectorAll('[data-album-id]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = btn.getAttribute('data-album-id');
      if(!id) return;
      location.hash = `#album:${id}`;
    });
  });

  // ===== bind delete =====
  listEl.querySelectorAll('[data-del-album-id]').forEach(btn=>{
    btn.addEventListener('click', async (ev)=>{
      ev.preventDefault();
      ev.stopPropagation();

      const id = btn.getAttribute('data-del-album-id');
      if(!id) return;

      const ok = window.confirm('空のアルバムのみ削除できます\nこのアルバムを削除しますか？');
      if(!ok) return;

      errEl.style.display = 'none';
      errEl.textContent = '';

      try{
        const r = await fetch(API.apiUrl(`/api/albums/${encodeURIComponent(id)}`), {
          method: 'DELETE',
          cache: 'no-store'
        });

        if(r.ok){
          await renderHome(root);
          return;
        }

        let detail = '';
        try{
          const j2 = await r.json();
          detail = (j2 && j2.detail) ? String(j2.detail) : '';
        }catch(_){}

        if(r.status === 409){
          errEl.style.display = 'block';
          errEl.textContent = '中身を削除してから空にしてください';
          return;
        }

        errEl.style.display = 'block';
        errEl.textContent = `アルバム削除 失敗：HTTP ${r.status}${detail ? ' / ' + detail : ''}`;
      }catch(e){
        errEl.style.display = 'block';
        errEl.textContent = `アルバム削除 失敗：${e.message}`;
      }
    });
  });
}

// ---- map helper ----
function initMap(){
  const el = document.getElementById('map');
  if(!el) return;


  if(window.__gojaMap){
    const map = window.__gojaMap;

    // ★重要：map が古い #map 要素に紐づいてたら作り直す
    try{
      const oldEl = map.getContainer && map.getContainer();
      if(oldEl !== el){
        try{ map.remove(); }catch(_){}
        window.__gojaMap = null;
        window.__gojaPinsInited = false;
      }else{
        try{ map.invalidateSize(true); }catch(_){}
        // pins は必要なら再初期化
        if(!window.__gojaPinsInited){
          const initPinsOnce = ()=>{
            if(window.__gojaPinsInited) return;
            try{ initMapPins(map); }catch(_){}
            window.__gojaPinsInited = true;
          };
          if(typeof map.whenReady === 'function'){
            map.whenReady(()=>initPinsOnce());
          }else{
            initPinsOnce();
          }
        }
        return;
      }
    }catch(_){
      // 何か変なら安全に作り直す
      try{ map.remove(); }catch(__){}
      window.__gojaMap = null;
      window.__gojaPinsInited = false;
    }
    // ここまで来たら「作り直し」に落ちる（下の new map 生成へ）
  }

  if(typeof window.L === 'undefined') return;

  const map = window.L.map(el, { zoomControl: false }).setView([36, 138], 5);
  window.__gojaMap = map;

  window.L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
  }).addTo(map);

  window.__gojaPinsInited = false;

  const initPinsOnce = ()=>{
    if(window.__gojaPinsInited) return;
    try{ initMapPins(map); }catch(_){}
    window.__gojaPinsInited = true;
  };

  if(typeof map.whenReady === 'function'){
    map.whenReady(()=>{
      setTimeout(()=>{
        try{ map.invalidateSize(true); }catch(_){}
        initPinsOnce();
      }, 60);
    });
  }else{
    setTimeout(()=>{
      try{ map.invalidateSize(true); }catch(_){}
      initPinsOnce();
    }, 60);
  }

  setTimeout(()=>{ try{ map.invalidateSize(true); }catch(_){} }, 50);
}
