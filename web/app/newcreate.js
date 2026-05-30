import { apiClient } from './api.js';
import { showConfirm } from './modal.js';
import { escapeHtml } from './util.js';

export async function renderNewCreate(root){
  root.innerHTML = `
    <div class="sectionTitle">NEW</div>

    <div class="card" style="margin-bottom:14px;">
      <div class="frame"></div>
      <div class="pad">
        <div style="font-weight:900;letter-spacing:.08em;font-size:18px;">新規アルバム</div>
        <div style="margin-top:6px;color:rgba(220,220,220,.65);font-size:12px;line-height:1.5;">
          アルバム名を入力
        </div>

        <div class="hr" style="margin:14px 0;"></div>

        <input class="field" id="name" placeholder="アルバム名" />

        <div style="margin-top:12px;display:flex;gap:10px;justify-content:flex-end;">
          <button class="btn small ghost" id="back" type="button">戻る</button>
          <button class="btn small primary" id="create" type="button">作成</button>
        </div>
      </div>
    </div>
  `;

  const nameEl = root.querySelector('#name');
  const btnBack = root.querySelector('#back');
  const btnCreate = root.querySelector('#create');

  btnBack.addEventListener('click', ()=>history.back());

  btnCreate.addEventListener('click', async ()=>{
    const name = (nameEl.value || '').trim();
    if(!name){
      await showConfirm({ title:'エラー', sub:'NEW', body:'アルバム名が空', okText:'OK', cancelText:'—' });
      return;
    }

    const ok = await showConfirm({
      title:'作成',
      sub:'NEW',
      body:`「${escapeHtml(name)}」を作成する`,
      okText:'作成',
      cancelText:'やめる'
    });
    if(!ok) return;

    try{
      const res = await apiClient.createAlbum(name);
      const id = res && res.id ? res.id : '';
      if(id){
        location.hash = `#album:${id}`;
      }else{
        location.hash = '#home';
      }
    }catch(e){
      await showConfirm({ title:'エラー', sub:'NEW', body:`/api/albums 失敗：${e.message}`, okText:'OK', cancelText:'—' });
    }
  });
}
