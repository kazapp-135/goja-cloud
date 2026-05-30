// web/app/map_pins.js
// GOJA CLOUD - Map Pins (A2 cluster, no manual, Japan-wide initial, C1 bottom sheet)
// - 追加ファイル/サムネ生成なし（HDD増やさない）
// - EXIF GPS があるメディアだけ対象
// - 既存APIだけで動かす（/api/albums と /api/albums/{id}/media を使う）
// - ★重要: tailscale serve の /goja-cloud 配下でも動くように apiUrl を通す

import { apiUrl } from './api.js';

// ===== style (ui.css をいじらない方針：このモジュールが1回だけ注入) =====
function ensureStyle(){
  if(document.getElementById('gojaMapPinsStyle')) return;
  const st = document.createElement('style');
  st.id = 'gojaMapPinsStyle';
  st.textContent = `
    /* bottom sheet */
    .pinSheet{
      position: fixed;
      left: 0; right: 0;
      bottom: 0;
      transform: translateY(110%);
      transition: transform .22s ease;
      z-index: 54;
      padding: 10px 14px calc(14px + env(safe-area-inset-bottom, 0px));
      background: rgba(0,0,0,.80);
      backdrop-filter: blur(10px);
      border-top: 1px solid rgba(255,255,255,.12);
    }
    .pinSheet.show{ transform: translateY(0); }

    .pinSheetTop{
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:10px;
      padding: 4px 4px 10px;
    }
    .pinSheetTitle{
      font-family: Orbitron, system-ui, sans-serif;
      letter-spacing: .18em;
      font-weight: 900;
      font-size: 11px;
      color: rgba(220,220,220,.75);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pinThumbRow{
      display:flex;
      gap:10px;
      overflow-x:auto;
      -webkit-overflow-scrolling: touch;
      scroll-snap-type: x mandatory;
      padding: 2px 2px 8px;
    }
    .pinThumb{
      flex: 0 0 auto;
      width: 130px;
      height: 92px;
      border-radius: 14px;
      overflow:hidden;
      border:1px solid rgba(255,255,255,.12);
      background: rgba(0,0,0,.35);
      scroll-snap-align: start;
      position: relative;
    }
    .pinThumb img, .pinThumb video{
      width:100%; height:100%;
      object-fit: cover;
      display:block;
    }
    .pinThumbBadge{
      position:absolute;
      left:8px; top:8px;
      font-family: Orbitron, system-ui, sans-serif;
      font-size: 9px;
      letter-spacing:.14em;
      padding: 4px 6px;
      border-radius: 999px;
      background: rgba(0,0,0,.55);
      border: 1px solid rgba(255,255,255,.14);
      color: rgba(220,220,220,.8);
    }
  `;
  document.head.appendChild(st);
}

// ===== viewer (album.js に依存せず、index.html の viewer 要素を直に使う) =====
function openViewer(items, startIndex){
  const viewer = document.getElementById('viewer');
  const rail   = document.getElementById('viewerRail');
  const title  = document.getElementById('viewerTitle');
  const close  = document.getElementById('viewerClose');
  if(!viewer || !rail || !title || !close) return;

  title.textContent = `${startIndex+1}/${items.length}`;

  rail.innerHTML = items.map((it)=> {
    if(it.kind === 'video'){
      return `
        <div class="viewerSlide">
          <video src="${it.src}" controls playsinline></video>
        </div>
      `;
    }
    if(it.kind === 'pdf'){
      return `
        <div class="viewerSlide">
          <iframe src="${it.src}"></iframe>
        </div>
      `;
    }
    return `
      <div class="viewerSlide">
        <img src="${it.src}" alt="" />
      </div>
    `;
  }).join('');

  viewer.classList.add('show');
  viewer.setAttribute('aria-hidden','false');

  requestAnimationFrame(()=>{
    rail.scrollLeft = rail.clientWidth * startIndex;
  });

  const onScroll = ()=>{
    const idx = Math.round(rail.scrollLeft / Math.max(1, rail.clientWidth));
    title.textContent = `${Math.min(items.length, idx+1)}/${items.length}`;
  };
  rail.addEventListener('scroll', onScroll);

  const onClose = ()=>{
    rail.removeEventListener('scroll', onScroll);
    viewer.classList.remove('show');
    viewer.setAttribute('aria-hidden','true');
  };
  close.onclick = onClose;

  window.addEventListener('hashchange', onClose, { once:true });
}

// ===== safe url helpers (★ /goja-cloud 対応) =====
function apiPath(p){
  // p は "/api/..." の想定
  try{
    if(typeof apiUrl === 'function') return apiUrl(p);
  }catch(_){}
  return p;
}

function fileUrl(mediaId){
  return apiPath(`/api/media/${encodeURIComponent(mediaId)}/file`);
}

async function fetchJsonPath(path){
  const r = await fetch(apiPath(path), { cache: 'no-store' });
  if(!r.ok){
    throw new Error(`HTTP ${r.status}`);
  }
  return await r.json();
}

/* =========================
   GPS抽出
   ========================= */
function toNum(v){
  if(typeof v === 'number' && Number.isFinite(v)) return v;
  if(typeof v === 'string'){
    const n = parseFloat(v);
    if(Number.isFinite(n)) return n;
  }
  return null;
}

function pickGps(it){
  // 直下
  let lat = toNum(it.lat ?? it.latitude ?? it.gps_lat ?? it.gpsLat ?? it.exif_lat ?? it.exifLat);
  let lon = toNum(it.lon ?? it.lng ?? it.longitude ?? it.gps_lon ?? it.gpsLon ?? it.exif_lon ?? it.exifLon);

  // ネスト候補
  if((lat == null || lon == null) && it.gps && typeof it.gps === 'object'){
    lat = lat ?? toNum(it.gps.lat ?? it.gps.latitude);
    lon = lon ?? toNum(it.gps.lon ?? it.gps.lng ?? it.gps.longitude);
  }
  if((lat == null || lon == null) && it.exif && typeof it.exif === 'object'){
    const g = it.exif.gps;
    if(g && typeof g === 'object'){
      lat = lat ?? toNum(g.lat ?? g.latitude);
      lon = lon ?? toNum(g.lon ?? g.lng ?? g.longitude);
    }
  }

  // 値域ざっくりチェック
  if(lat == null || lon == null) return null;
  if(lat < -90 || lat > 90) return null;
  if(lon < -180 || lon > 180) return null;

  return { lat, lon };
}

// ===== data load (既存APIだけで集める) =====
async function loadAllGpsMedia(){
  const a = await fetchJsonPath('/api/albums');
  const albums = a.albums || [];

  const out = [];
  for(const al of albums){
    try{
      const m = await fetchJsonPath(`/api/albums/${encodeURIComponent(al.id)}/media`);
      for(const it of (m.media || [])){
        const gps = pickGps(it);
        if(!gps) continue;
        out.push({
          albumId: al.id,
          mediaId: it.id,
          kind: it.kind || 'image',
          lat: gps.lat,
          lon: gps.lon
        });
      }
    }catch(_){
      // ここで落としても map 全体を殺さない
    }
  }
  return out;
}

// ===== A2 simple clustering (grid by zoom) =====
function gridKey(lat, lon, zoom){
  const step =
    zoom <= 4 ? 1.0 :
    zoom <= 5 ? 0.5 :
    zoom <= 6 ? 0.25 :
    zoom <= 7 ? 0.12 :
    zoom <= 8 ? 0.06 :
    zoom <= 9 ? 0.03 :
    zoom <= 10 ? 0.015 : 0.008;

  const a = Math.round(lat / step) * step;
  const b = Math.round(lon / step) * step;
  return `${a.toFixed(6)},${b.toFixed(6)},${step}`;
}

function buildClusters(points, zoom){
  const mp = new Map();
  for(const p of points){
    const k = gridKey(p.lat, p.lon, zoom);
    if(!mp.has(k)){
      mp.set(k, { lat: p.lat, lon: p.lon, items: [p] });
    }else{
      mp.get(k).items.push(p);
    }
  }
  const clusters = [];
  for(const v of mp.values()){
    const n = v.items.length;
    let slat=0, slon=0;
    for(const it of v.items){ slat += it.lat; slon += it.lon; }
    clusters.push({ lat: slat/n, lon: slon/n, items: v.items });
  }
  return clusters;
}

// ===== bottom sheet =====
function ensureSheet(){
  let el = document.getElementById('pinSheet');
  if(el) return el;

  el = document.createElement('div');
  el.id = 'pinSheet';
  el.className = 'pinSheet';
  el.innerHTML = `
    <div class="pinSheetTop">
      <div class="pinSheetTitle" id="pinSheetTitle">PIN</div>
      <button class="btn small ghost" id="pinSheetClose">閉じる</button>
    </div>
    <div class="pinThumbRow" id="pinThumbRow"></div>
  `;
  document.body.appendChild(el);

  el.querySelector('#pinSheetClose').addEventListener('click', ()=>{
    el.classList.remove('show');
  });
  return el;
}

function showSheet(cluster){
  const sheet = ensureSheet();
  const title = sheet.querySelector('#pinSheetTitle');
  const row   = sheet.querySelector('#pinThumbRow');

  const items = cluster.items.map(x=>({
    id: x.mediaId,
    kind: x.kind,
    src: fileUrl(x.mediaId),
    albumId: x.albumId,
  }));

  title.textContent = `PIN  ${items.length} ITEMS`;
  row.innerHTML = items.map((it, idx)=>{
    const badge = it.kind === 'video' ? 'VIDEO' : (it.kind === 'pdf' ? 'PDF' : 'IMG');
    if(it.kind === 'video'){
      return `
        <div class="pinThumb" data-idx="${idx}">
          <video src="${it.src}" muted playsinline preload="metadata"></video>
          <div class="pinThumbBadge">${badge}</div>
        </div>
      `;
    }
    return `
      <div class="pinThumb" data-idx="${idx}">
        <img src="${it.src}" alt="" loading="lazy" />
        <div class="pinThumbBadge">${badge}</div>
      </div>
    `;
  }).join('');

  row.querySelectorAll('[data-idx]').forEach(el=>{
    el.addEventListener('click', ()=>{
      const idx = Number(el.getAttribute('data-idx') || '0');
      openViewer(items, idx);
    });
  });

  sheet.classList.add('show');
}

// ===== public init =====
export function initMapPins(map){
  ensureStyle();

  const L = window.L;
  if(!L || !map) return { refresh: async()=>{} };

  let allPoints = [];
  const layer = L.layerGroup().addTo(map);

  function clear(){
    layer.clearLayers();
  }

  function render(){
    if(!map) return;
    clear();

    const zoom = map.getZoom();
    const clusters = buildClusters(allPoints, zoom);

    for(const c of clusters){
      const n = c.items.length;
      const label = n >= 2 ? String(n) : '';

      const icon = L.divIcon({
        className: 'gojaCluster',
        html: `
          <div style="
            width:${n>=2?38:18}px;height:${n>=2?38:18}px;
            border-radius:999px;
            background: rgba(242,176,0,.85);
            border: 2px solid rgba(0,0,0,.7);
            display:flex;align-items:center;justify-content:center;
            color: rgba(0,0,0,.9);
            font-family: Orbitron, system-ui, sans-serif;
            font-weight: 900;
            letter-spacing:.06em;
            box-shadow: 0 10px 22px rgba(0,0,0,.45);
          ">${label}</div>
        `,
        iconSize: [n>=2?38:18, n>=2?38:18],
        iconAnchor: [n>=2?19:9, n>=2?19:9],
      });

      const mk = L.marker([c.lat, c.lon], { icon }).addTo(layer);
      mk.on('click', ()=>{
        showSheet(c);
      });
    }
  }

  async function refresh(){
    try{
      allPoints = await loadAllGpsMedia();
    }catch(_){
      allPoints = [];
    }
    render();
  }

  map.on('zoomend', render);
  map.on('moveend', render);

  // 初回：日本全体が見えるくらい（だいたい）
  try{
    map.setView([36.0, 138.0], 5);
  }catch(_){}

  refresh();

  return { refresh };
}
