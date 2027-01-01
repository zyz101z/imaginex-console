// Sends landed fish to the ImagineX record boards (/api/stillwater, shown on the site's Leaderboard page).
// Nothing about other players is shown in the game. Catches wait in save.out until there is a nickname and a connection.
const name = () => { try { return String(JSON.parse(localStorage.getItem('imaginex_profile') || 'null')?.nickname || '').trim(); } catch { return ''; } };
export function queue(save, f, t = Date.now()) { const o = save.out ||= {}; if (!o[f.sp] || f.kg >= o[f.sp].kg) o[f.sp] = { kg:f.kg, t }; }
/** Fish landed before the boards existed count too, once. */
export function backfill(save) { if (save.out) return; save.out = {}; for (const [sp, b] of Object.entries(save.book || {})) if (b.kg > 0) queue(save, { sp, kg:b.kg }, save.catches?.find(c => c.sp === sp && c.kg === b.kg)?.d || 0); }
let busy = false, asked = false;
export async function send(save, store, ask = false) {
  const nickname = name(), sent = Object.entries(save.out || {}); if (!sent.length || busy) return;
  if (!nickname) { if (ask && !asked && window.parent !== window) { asked = true; window.parent.postMessage({ type:'imaginex-need-name', gameId:'stillwater' }, location.origin); } return; }
  busy = true;
  try { const r = await fetch('/api/stillwater', { method:'POST', keepalive:true, headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ nickname, fish:sent.map(([sp, v]) => ({ sp, ...v })) }) });
    if (r.ok) { for (const [sp, v] of sent) if (save.out[sp] === v) delete save.out[sp]; store(); } } catch { /* offline: it goes with the next fish */ }
  busy = false;
}
