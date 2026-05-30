let toastTimer = null;

export function showConfirm({ title='確認', sub='—', body='—', okText='OK', cancelText='やめる' } = {}){
  const modal = document.getElementById('modal');
  const t1 = document.getElementById('modalTitle');
  const t2 = document.getElementById('modalSub');
  const b  = document.getElementById('modalBody');
  const ok = document.getElementById('modalOk');
  const ng = document.getElementById('modalCancel');

  t1.textContent = title;
  t2.textContent = sub;
  b.textContent  = body;
  ok.textContent = okText;
  ng.textContent = cancelText;

  modal.classList.add('show');
  modal.setAttribute('aria-hidden','false');

  return new Promise((resolve)=>{
    const cleanup = ()=>{
      ok.onclick = null;
      ng.onclick = null;
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden','true');
    };
    ok.onclick = ()=>{ cleanup(); resolve(true); };
    ng.onclick = ()=>{ cleanup(); resolve(false); };
  });
}

export function toast(msg='OK'){
  if(toastTimer) clearTimeout(toastTimer);
  // “通知専用UI”作るの面倒なので一旦モーダルを軽く使う（自動で消える）
  showConfirm({ title:'通知', sub:'GOJA', body:msg, okText:'OK', cancelText:'閉じる' }).then(()=>{});
  toastTimer = setTimeout(()=>{
    const modal = document.getElementById('modal');
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden','true');
  }, 900);
}
