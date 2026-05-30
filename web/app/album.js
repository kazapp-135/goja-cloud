// web/app/album.js
import { apiClient, fileUrl, apiUrl } from './api.js';
import { showConfirm } from './modal.js';
import { escapeHtml, escapeAttr } from './util.js';

function thumbUrl(id, size=360){
  return apiUrl(`/api/media/${encodeURIComponent(id)}/thumb?size=${size}`);
}
function previewUrl(id, max=1280){
  return apiUrl(`/api/media/${encodeURIComponent(id)}/preview?max=${max}`);
}

export async function renderAlbum(root, albumId){
  // 互換：もし albumId が空なら hash から拾う（#album:ID / #album?id=ID の両対応）
  if(!albumId){
    const h = (location.hash || '');
    if(h.startsWith('#album:')) albumId = h.slice('#album:'.length);
    if(!albumId && h.startsWith('#album?')){
      try{
        const q = h.slice('#album?'.length);
        const p = new URLSearchParams(q);
        albumId = p.get('id') || '';
      }catch(_){}
    }
  }
  albumId = (albumId || '').trim();

  ensureSelStyle();

  root.innerHTML = `
    <div class="subbar">
      <div class="title">ALBUM</div>
      <div class="pills">
        <div class="pill" id="pill">----</div>
        <button class="btn small ghost" id="select" type="button">選択</button>
        <button class="btn small ghost" id="back" type="button">戻る</button>
      </div>
    </div>

    <div class="sectionTitle">MEDIA</div>
    <div class="mediaGrid" id="grid"></div>

    <div style="height:14px"></div>

    <div class="card" style="padding:14px;">
      <div class="frame" style="border-color:rgba(255,255,255,.14)"></div>
      <div style="font-weight:900;letter-spacing:.06em;">追加</div>
      <div style="margin-top:10px;display:grid;gap:10px;">
        <input class="field" id="who" placeholder="アップロード者（ひらがな）" style="max-width:320px;margin:0 auto;display:block;"/>
        <input class="field" id="files" type="file" multiple />
        <button class="btn primary" id="upload" type="button">アップロード</button>
      </div>
    </div>

    <!-- selection action bar (ui.cssは触らない) -->
    <div id="selBar" style="
      position:fixed;
      left:0; right:0;
      bottom:0;
      padding: 10px 18px calc(10px + env(safe-area-inset-bottom, 0px));
      display:none;
      gap:12px;
      background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.70) 25%, rgba(0,0,0,.92));
      backdrop-filter: blur(8px);
      z-index: 70;
    ">
      <button class="btn" id="selCancel" type="button" style="flex:1;">解除</button>
      <button class="btn primary" id="selSave" type="button" style="flex:1;">保存</button>
      <button class="btn danger" id="selDelete" type="button" style="flex:1;">削除</button>
    </div>
  `;

  const grid = root.querySelector('#grid');
  const pill = root.querySelector('#pill');

  const btnBack   = root.querySelector('#back');
  const btnSelect = root.querySelector('#select');

  const selBar    = root.querySelector('#selBar');
  const selCancel = root.querySelector('#selCancel');
  const selSave   = root.querySelector('#selSave');
  const selDelete = root.querySelector('#selDelete');

  const whoEl   = root.querySelector('#who');
  const filesEl = root.querySelector('#files');
  const upBtn   = root.querySelector('#upload');

  // viewer controls（index.html の viewer を使う）
  const viewer = document.getElementById('viewer');
  const viewerRail = document.getElementById('viewerRail');
  const viewerTitle = document.getElementById('viewerTitle');
  const viewerClose = document.getElementById('viewerClose');

  let media = [];
  let selectMode = false;
  const selected = new Set(); // mediaId

  btnBack.addEventListener('click', ()=>history.back());

  btnSelect.addEventListener('click', ()=>{
    setSelectMode(!selectMode);
  });

  selCancel.addEventListener('click', ()=>{
    selected.clear();
    setSelectMode(false);
    updateSelUI();
  });

  // ===== 保存（共有シート方式） =====
  selSave.addEventListener('click', async ()=>{
    if(selected.size === 0) return;

    const ok = await showConfirm({
      title: '保存',
      sub: 'SELECT',
      body: `${selected.size} 件を保存（共有）する`,
      okText: '保存',
      cancelText: 'やめる'
    });
    if(!ok) return;

    const ids = Array.from(selected);

    // iPhoneが落ちにくい安全上限（重いなら 3〜5 に下げる）
    const MAX = 6;
    const useIds = ids.slice(0, MAX);

    try{
      // Web Share は https（secure context）必須
      if(!navigator.share){
        // 共有が無い環境は「1件だけ」別タブ
        const one = useIds[0];
        const url = apiUrl(`/api/media/${encodeURIComponent(one)}/file`);

        window.open(url, '_blank', 'noopener');
        await showConfirm({
          title:'注意',
          sub:'SAVE',
          body:'この環境は共有シート非対応なので、1件だけ別タブで開いた。',
          okText:'OK',
          cancelText:'—'
        });
        return;
      }

      const files = [];
      for(const id of useIds){
        const url = apiUrl(`/api/media/${encodeURIComponent(id)}/file`);
        const r = await fetch(url, { cache: 'no-store' });
        if(!r.ok) throw new Error(`download failed: ${id} HTTP ${r.status}`);

        const blob = await r.blob();
        const ct = (blob.type || '').toLowerCase();

        const ext =
          ct.includes('jpeg') ? 'jpg' :
          ct.includes('png')  ? 'png' :
          ct.includes('mp4')  ? 'mp4' :
          ct.includes('pdf')  ? 'pdf' : 'bin';

        files.push(new File([blob], `goja_${id}.${ext}`, { type: blob.type || 'application/octet-stream' }));
      }

      if(navigator.canShare && !navigator.canShare({ files })){
        throw new Error('この端末では複数ファイル共有ができない（canShare NG）');
      }

      await navigator.share({
        files,
        title: 'GOJA CLOUD',
        text: `${files.length} items`
      });

      if(ids.length > MAX){
        await showConfirm({
          title:'注意',
          sub:'SAVE',
          body:`一度に重いので ${MAX} 件だけ共有した（残り ${ids.length - MAX} 件）`,
          okText:'OK',
          cancelText:'—'
        });
      }
    }catch(e){
      await showConfirm({
        title:'エラー',
        sub:'SAVE',
        body:`保存（共有）が失敗：${escapeHtml(String(e && e.message ? e.message : e))}`,
        okText:'OK',
        cancelText:'—'
      });
    }
  });

  selDelete.addEventListener('click', async ()=>{
    if(selected.size === 0) return;

    const ok = await showConfirm({
      title: '削除',
      sub: 'SELECT',
      body: `${selected.size} 件を削除（ゴミ箱へ）する`,
      okText: '削除',
      cancelText: 'やめる'
    });
    if(!ok) return;

    const ids = Array.from(selected);

    // 体感優先：先にUIから消す
    const kill = new Set(ids);
    media = media.filter(m => !kill.has(m.id));
    selected.clear();
    setSelectMode(false);
    renderGrid();
    updateSelUI();

    try{
      for(const id of ids){
        await apiClient.moveToTrash(id);
      }
    }catch(e){
      await showConfirm({
        title:'エラー',
        sub:'DELETE',
        body:`削除APIが失敗：${escapeHtml(String(e && e.message ? e.message : e))}`,
        okText:'OK',
        cancelText:'—'
      });
    }

    await reload();
  });

  upBtn.addEventListener('click', async ()=>{
    if(!albumId){
      await showConfirm({ title:'エラー', sub:'UPLOAD', body:'albumId が空', okText:'OK', cancelText:'—' });
      return;
    }
    const who = (whoEl.value || '').trim();
    const files = filesEl.files ? Array.from(filesEl.files) : [];
    if(!who){
      await showConfirm({ title:'エラー', sub:'UPLOAD', body:'アップロード者（ひらがな）を入力', okText:'OK', cancelText:'—' });
      return;
    }
    if(files.length === 0){
      await showConfirm({ title:'エラー', sub:'UPLOAD', body:'ファイルが選択されてない', okText:'OK', cancelText:'—' });
      return;
    }

    const ok = await showConfirm({
      title:'アップロード',
      sub:'ADD',
      body:`${files.length} 件を追加する`,
      okText:'追加',
      cancelText:'やめる'
    });
    if(!ok) return;

    try{
      await apiClient.uploadFiles(albumId, who, files);
      filesEl.value = '';
      await reload();
    }catch(e){
      await showConfirm({
        title:'エラー',
        sub:'UPLOAD',
        body:`アップロード失敗：${escapeHtml(String(e && e.message ? e.message : e))}`,
        okText:'OK',
        cancelText:'—'
      });
    }
  });

  function setSelectMode(on){
    selectMode = !!on;
    btnSelect.textContent = selectMode ? '選択中' : '選択';
    selBar.style.display = selectMode ? 'flex' : 'none';

    if(!selectMode){
      selected.clear();
    }
    updateSelUI();
    syncSelectedClasses();
  }

  function updateSelUI(){
    if(selectMode){
      pill.textContent = `SELECT ${selected.size}`;
    }else{
      pill.textContent = `${media.length} ITEMS`;
    }

    const has = selected.size > 0;
    selSave.style.opacity = has ? '' : '0.35';
    selDelete.style.opacity = has ? '' : '0.35';
    selSave.style.pointerEvents = has ? '' : 'none';
    selDelete.style.pointerEvents = has ? '' : 'none';
  }

  function renderGrid(){
    if(!grid) return;

    if(!Array.isArray(media) || media.length === 0){
      grid.innerHTML = `<div style="color:rgba(220,220,220,.6);padding:8px 0;">メディアなし</div>`;
      if(!selectMode) pill.textContent = `0 ITEMS`;
      return;
    }

    grid.innerHTML = media.map(m=>{
      const id = m.id;
      const kind = m.kind || 'image';
      const src = (kind === 'image') ? thumbUrl(id, 360) : fileUrl(id);
      const badge = kind === 'video' ? 'VIDEO' : (kind === 'pdf' ? 'PDF' : 'IMG');

      let inner = '';
      if(kind === 'video'){
        inner = `<video src="${src}" muted playsinline preload="metadata"></video>`;
      }else if(kind === 'pdf'){
        inner = `<iframe src="${src}" title="pdf"></iframe>`;
      }else{
        inner = `<img src="${src}" alt="" loading="lazy">`;
      }

      const isSel = selected.has(id);

      return `
        <div class="mediaItem ${isSel ? 'gojaSelOn' : ''}" data-id="${escapeAttr(id)}" data-kind="${escapeAttr(kind)}">
          ${inner}
          <div class="badge">${badge}</div>
          <div class="gojaSelDot"></div>
        </div>
      `;
    }).join('');

    // click handlers
    grid.querySelectorAll('.mediaItem[data-id]').forEach(el=>{
      el.addEventListener('click', ()=>{
        const id = el.getAttribute('data-id');
        if(!id) return;

        if(selectMode){
          if(selected.has(id)) selected.delete(id);
          else selected.add(id);
          updateSelUI();
          syncSelectedClasses();
          return;
        }

        // open viewer
        openViewerById(id);
      });
    });
  }

  function syncSelectedClasses(){
    if(!grid) return;
    grid.querySelectorAll('.mediaItem[data-id]').forEach(el=>{
      const id = el.getAttribute('data-id');
      const on = id && selected.has(id);
      if(on) el.classList.add('gojaSelOn');
      else el.classList.remove('gojaSelOn');
    });
  }

  function openViewerById(id){
    if(!viewer || !viewerRail || !viewerTitle || !viewerClose) return;

    const items = media.map(it=>{
      const kind = it.kind || 'image';
      const src = (kind === 'image') ? previewUrl(it.id, 1280) : fileUrl(it.id);
      return { id: it.id, kind, src };
    });

    const startIdx = Math.max(0, items.findIndex(x=>x.id === id));
    viewer.classList.add('show');
    viewer.setAttribute('aria-hidden','false');
    viewerTitle.textContent = `${startIdx+1}/${items.length}`;

    viewerRail.innerHTML = items.map((it)=>`
      <div class="viewerSlide">
        ${it.kind === 'video'
          ? `<video src="${it.src}" controls playsinline></video>`
          : (it.kind === 'pdf'
              ? `<iframe src="${it.src}" title="pdf"></iframe>`
              : `<img src="${it.src}" alt="">`
            )
        }
      </div>
    `).join('');

    requestAnimationFrame(()=>{
      const w = viewerRail.clientWidth;
      viewerRail.scrollLeft = w * startIdx;
    });

    const onScroll = ()=>{
      const w = Math.max(1, viewerRail.clientWidth);
      const idx = Math.round(viewerRail.scrollLeft / w);
      viewerTitle.textContent = `${Math.min(items.length, idx+1)}/${items.length}`;
    };
    viewerRail.addEventListener('scroll', onScroll);

    const onClose = ()=>{
      viewerRail.removeEventListener('scroll', onScroll);
      viewer.classList.remove('show');
      viewer.setAttribute('aria-hidden','true');
      viewerRail.innerHTML = '';
    };
    viewerClose.onclick = onClose;

    window.addEventListener('hashchange', onClose, { once:true });
  }

  async function reload(){
    if(!albumId){
      media = [];
      renderGrid();
      updateSelUI();
      return;
    }

    try{
      const j = await apiClient.listMedia(albumId);
      media = (j && j.media) ? j.media : [];
    }catch(e){
      media = [];
      await showConfirm({
        title:'エラー',
        sub:'ALBUM',
        body:`読み込み失敗：${escapeHtml(String(e && e.message ? e.message : e))}`,
        okText:'OK',
        cancelText:'—'
      });
    }

    renderGrid();
    updateSelUI();
  }

  await reload();
}

/* =========================
   selection css injection
   ========================= */
function ensureSelStyle(){
  if(document.getElementById('gojaSelStyle')) return;
  const st = document.createElement('style');
  st.id = 'gojaSelStyle';
  st.textContent = `
    .mediaItem{ position:relative; }
    .gojaSelDot{
      position:absolute;
      right:12px;
      top:12px;
      width:18px;
      height:18px;
      border-radius:999px;
      border:2px solid rgba(242,176,0,.85);
      background: rgba(0,0,0,.25);
      box-shadow: 0 0 0 2px rgba(0,0,0,.35);
      opacity:0;
      transform: scale(.92);
      transition: opacity .14s ease, transform .14s ease;
      pointer-events:none;
    }
    .gojaSelOn .gojaSelDot{
      opacity:1;
      transform: scale(1);
      background: rgba(242,176,0,.85);
      border-color: rgba(0,0,0,.65);
    }
  `;
  document.head.appendChild(st);
}

function sleep(ms){
  return new Promise(r=>setTimeout(r, ms));
}
