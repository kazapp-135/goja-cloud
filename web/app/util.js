export function escapeHtml(s=''){
  return String(s).replace(/[&<>"']/g, (m)=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[m]));
}

export function escapeAttr(s=''){
  // 属性用：ざっくり安全に
  return escapeHtml(s).replace(/`/g, '&#96;');
}
