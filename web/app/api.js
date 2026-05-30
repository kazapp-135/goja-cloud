// web/app/api.js
// GOJA CLOUD API helper (Cloudflare Tunnel Routing)

// 💡 ラズパイ5へ直結する魔法のトンネルURL
const API_BASE_URL = "https://sort-increased-episode-retired.trycloudflare.com";

export function apiUrl(path){
  // path は "/api/..." の想定。常にトンネルのURLを強制的に付ける
  const p = (path || '').startsWith('/') ? path : ('/' + path);
  return API_BASE_URL + p;
}

async function jsonFetch(url, opts){
  const r = await fetch(url, {
    cache: 'no-store',
    ...opts
  });
  if (!r.ok) {
    const t = await safeText(r);
    throw new Error(`HTTP ${r.status} ${t}`);
  }
  return await r.json();
}

async function safeText(r){
  try { return await r.text(); } catch (_) { return ''; }
}

// util: media file url (original)
export function fileUrl(mediaId){
  return apiUrl(`/api/media/${encodeURIComponent(mediaId)}/file`);
}

// low-level json api
export async function api(path){
  return jsonFetch(apiUrl(path));
}

export const apiClient = {
  // albums
  async listAlbums(){
    return jsonFetch(apiUrl('/api/albums'));
  },

  async createAlbum(name){
    const fd = new FormData();
    fd.append('name', name);
    return jsonFetch(apiUrl('/api/albums'), { method: 'POST', body: fd });
  },

  async deleteAlbum(id){
    const r = await fetch(apiUrl(`/api/albums/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      cache: 'no-store'
    });
    if (!r.ok) {
      const t = await safeText(r);
      throw new Error(`HTTP ${r.status} ${t}`);
    }
    return { ok: true };
  },

  async listMedia(albumId){
    return jsonFetch(apiUrl(`/api/albums/${encodeURIComponent(albumId)}/media`));
  },

  async uploadFiles(albumId, uploadedBy, files){
    const fd = new FormData();
    fd.append('uploaded_by', uploadedBy);
    for (const f of files) fd.append('files', f);

    const r = await fetch(apiUrl(`/api/albums/${encodeURIComponent(albumId)}/upload`), {
      method: 'POST',
      body: fd
    });
    if (!r.ok) {
      const t = await safeText(r);
      throw new Error(`HTTP ${r.status} ${t}`);
    }
    return await r.json();
  },

  async moveToTrash(mediaId){
    const r = await fetch(apiUrl(`/api/media/${encodeURIComponent(mediaId)}/trash`), {
      method: 'POST',
      cache: 'no-store'
    });
    if (!r.ok) {
      const t = await safeText(r);
      throw new Error(`HTTP ${r.status} ${t}`);
    }
    return { ok: true };
  },

  // trash
  async listTrash(){
    return jsonFetch(apiUrl('/api/trash'));
  },

  async restoreTrash(mediaId){
    return jsonFetch(apiUrl(`/api/trash/${encodeURIComponent(mediaId)}/restore`), { method: 'POST' });
  },

  async purgeTrash(mediaId){
    const r = await fetch(apiUrl(`/api/trash/${encodeURIComponent(mediaId)}/purge`), {
      method: 'DELETE',
      cache: 'no-store'
    });
    if (!r.ok) {
      const t = await safeText(r);
      throw new Error(`HTTP ${r.status} ${t}`);
    }
    return { ok: true };
  },

  // auth
  async authMeta(){
    return jsonFetch(apiUrl('/api/auth/meta'));
  },

  async authVerify(answers){
    return jsonFetch(apiUrl('/api/auth/verify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(answers || [])
    });
  }
};