import { apiClient } from './api.js';
import { showConfirm } from './modal.js';
import { escapeHtml } from './util.js';

// AUTH state key
const KEY_OK = 'goja_auth_ok_v1';

export async function renderAuth(root){
  root.innerHTML = `
    <div class="sectionTitle">AUTH</div>

    <div class="card" style="margin-bottom:14px;">
      <div class="frame"></div>
      <div class="pad">
        <div style="font-weight:900;letter-spacing:.08em;font-size:18px;">合言葉</div>
        <div style="margin-top:6px;color:rgba(220,220,220,.65);font-size:12px;line-height:1.5;">
          3問連続で正解で解錠
        </div>

        <div class="hr" style="margin:14px 0;"></div>

        <div id="qa"></div>

        <div style="margin-top:12px;display:flex;gap:10px;justify-content:flex-end;">
          <button class="btn small ghost" id="reset" type="button">やり直し</button>
          <button class="btn small primary" id="go" type="button">OK</button>
        </div>
      </div>
    </div>
  `;

  // すでにOKならhomeへ
  if(isAuthed()){
    location.hash = '#home';
    return;
  }

  const qaEl = root.querySelector('#qa');
  const btnReset = root.querySelector('#reset');
  const btnGo = root.querySelector('#go');

  // メタ取得（/goja-cloud/api/auth/meta 経由）
  let meta;
  try{
    meta = await apiClient.authMeta();
  }catch(e){
    await showConfirm({
      title:'エラー',
      sub:'AUTH',
      body:`auth/meta 失敗：${e.message}`,
      okText:'OK',
      cancelText:'—'
    });
    return;
  }

  const questions = (meta && meta.questions) ? meta.questions : [];
  const choices   = (meta && meta.choices)   ? meta.choices   : [];

  // ★固定：先頭から3問（君の「宇宙/白ちょんまげ/結婚」の順を崩さない）
  const picked = questions.slice(0, 3);

  // answers
  let sel = new Array(picked.length).fill('');

  function renderQA(){
    if(picked.length === 0){
      qaEl.innerHTML = `<div style="color:rgba(220,220,220,.6);">質問がありません</div>`;
      btnGo.style.opacity = '0.35';
      btnGo.style.pointerEvents = 'none';
      return;
    }

    qaEl.innerHTML = picked.map((q, i)=>{
      return `
        <div class="card" style="margin-top:${i===0?'0':'12px'};background:rgba(0,0,0,.18);">
          <div class="frame" style="border-color:rgba(255,255,255,.10)"></div>
          <div style="padding:14px;">
            <div style="font-family:Orbitron,system-ui,sans-serif;letter-spacing:.22em;font-size:11px;color:rgba(220,220,220,.55);">
              Q${i+1}
            </div>
            <div style="margin-top:8px;font-weight:900;letter-spacing:.06em;">
              ${escapeHtml(String(q))}
            </div>

            <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              ${choices.map(c=>`
                <button
                  class="btn authChoiceBtn"
                  data-idx="${i}"
                  data-val="${escapeAttr(String(c))}"
                  type="button"
                  style="padding:12px 10px;">
                  ${escapeHtml(String(c))}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }).join('');

    qaEl.querySelectorAll('.authChoiceBtn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const i = Number(btn.getAttribute('data-idx'));
        const v = btn.getAttribute('data-val') || '';
        sel[i] = unescapeAttr(v);

        // 見た目：同じ質問(i)のボタンから primary を外して、押したやつだけ primary
        qaEl.querySelectorAll(`.authChoiceBtn[data-idx="${i}"]`).forEach(b=>{
          b.classList.remove('primary');
        });
        btn.classList.add('primary');
      });
    });
  }

  btnReset.addEventListener('click', ()=>{
    sel = new Array(picked.length).fill('');
    renderQA();
  });

  btnGo.addEventListener('click', async ()=>{
    if(sel.some(v => !v)){
      await showConfirm({
        title:'エラー',
        sub:'AUTH',
        body:'未選択があります',
        okText:'OK',
        cancelText:'—'
      });
      return;
    }

    let res;
    try{
      res = await apiClient.authVerify(sel);
    }catch(e){
      await showConfirm({
        title:'エラー',
        sub:'AUTH',
        body:`auth/verify 失敗：${e.message}`,
        okText:'OK',
        cancelText:'—'
      });
      return;
    }

    if(res && res.ok){
      setAuthed();

      // ★Safariクラッシュ回避：余計なイベント発火なし、hashを1回だけ変える
      location.hash = '#home';
      return;
    }

    await showConfirm({
      title:'エラー',
      sub:'AUTH',
      body:'不正解',
      okText:'OK',
      cancelText:'—'
    });
  });

  renderQA();
}

function isAuthed(){
  try{
    return localStorage.getItem(KEY_OK) === '1';
  }catch(_){
    return false;
  }
}

function setAuthed(){
  try{
    localStorage.setItem(KEY_OK, '1');
  }catch(_){}
}

function escapeAttr(s){
  return String(s)
    .replace(/&/g,'&amp;')
    .replace(/"/g,'&quot;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;');
}

// data-val から戻す（choicesは普通の文字だけだが念のため）
function unescapeAttr(s){
  return String(s)
    .replace(/&quot;/g,'"')
    .replace(/&gt;/g,'>')
    .replace(/&lt;/g,'<')
    .replace(/&amp;/g,'&');
}
