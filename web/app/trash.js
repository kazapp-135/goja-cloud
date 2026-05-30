import { apiClient, fileUrl } from './api.js';
import { showConfirm } from './modal.js';
import { escapeHtml } from './util.js';

export async function renderTrash(root){
  root.innerHTML = `
    <div class="sectionTitle">TRASH</div>
    <div class="card" style="margin-bottom:14px;">
      <div class="frame"></div>
      <div class="pad">
        <div style="font-weight:900;letter-spacing:.08em;font-size:18px;">ゴミ箱</div>
        <div style="margin-top:6px;color:rgba(220,220,220,.65);font-size:12px;line-height:1.5;">
          復元 / 完全削除
        </div>

        <div class="hr" style="margin:14px 0;"></div>

        <div id="list"></div>
      </div>
    </div>
  `;

  const list = root.querySelector('#list');

  let j;
  try{
    j = await apiClient.listTrash();
  }catch(e){
    list.innerHTML = `<div style="color:rgba(240,60,60,.85);">/api/trash 失敗：${escapeHtml(e.message)}</div>`;
    return;
  }

  const items = (j && j.trash) ? j.trash : [];
  if(!items.length){
    list.innerHTML = `<div style="color:rgba(220,220,220,.6);">空</div>`;
    return;
  }

  list.innerHTML = items.map(it=>{
    const id = it.id || '';
    const name = it.original_filename || it.stored_path || id;
    const kind = it.kind || 'image';
    const src = fileUrl(id);

    return `
      <div class="card" style="margin-top:12px;background:rgba(0,0,0,.18);">
        <div class="frame" style="border-color:rgba(255,255,255,.10)"></div>
        <div style="padding:14px;">
          <div style="font-family:Orbitron,system-ui,sans-serif;letter-spacing:.22em;font-size:11px;color:rgba(220,220,220,.55);">
            ${escapeHtml(kind.toUpperCase())}
          </div>
          <div style="margin-top:8px;font-weight:900;letter-spacing:.06em;word-break:break-word;">
            ${escapeHtml(String(name))}
          </div>

          <div style="margin-top:10px;">
            ${kind === 'video'
              ? `<video src="${src}" controls playsinline style="width:100%;border-radius:14px;"></video>`
              : (kind === 'pdf'
                  ? `<iframe src="${src}" title="pdf" style="width:100%;height:240px;border:0;border-radius:14px;"></iframe>`
                  : `<img src="${src}" alt="" style="width:100%;height:240px;object-fit:cover;border-radius:14px;">`
                )
            }
          </div>

          <div style="margin-top:12px;display:flex;gap:10px;justify-content:flex-end;">
            <button class="btn small ghost" data-act="restore" data-id="${escapeAttr(id)}" type="button">復元</button>
            <button class="btn small danger" data-act="purge" data-id="${escapeAttr(id)}" type="button">完全削除</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('button[data-act][data-id]').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      const act = btn.getAttribute('data-act');
      const id = btn.getAttribute('data-id');
      if(!id) return;

      if(act === 'restore'){
        const ok = await showConfirm({
          title:'復元',
          sub:'TRASH',
          body:'このメディアを復元する',
          okText:'復元',
          cancelText:'やめる'
        });
        if(!ok) return;

        try{
          await apiClient.restoreTrash(id);
          await renderTrash(root);
        }catch(e){
          await showConfirm({ title:'エラー', sub:'TRASH', body:`復元失敗：${e.message}`, okText:'OK', cancelText:'—' });
        }
      }

      if(act === 'purge'){
        const ok = await showConfirm({
          title:'完全削除',
          sub:'TRASH',
          body:'このメディアを完全削除する（戻せない）',
          okText:'削除',
          cancelText:'やめる'
        });
        if(!ok) return;

        try{
          await apiClient.purgeTrash(id);
          await renderTrash(root);
        }catch(e){
          await showConfirm({ title:'エラー', sub:'TRASH', body:`削除失敗：${e.message}`, okText:'OK', cancelText:'—' });
        }
      }
    });
  });
}

function escapeAttr(s){
  return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
