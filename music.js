// "What are we listening to": no player and no song files. You tap or type what you're listening to,
// and that is saved ONCE (no timers, no heartbeat) at couples/{id}.np.{uid} = {t, a, on, ts}.
// Your list of songs lives only on this phone, not in the database.
let C = null, upd = null, tgOpen = null, D = null, open = false;
const jget = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let SONGS = jget('m_songs', []); // [{t, a}] newest first, saved on this phone only
// one-time tidy-up of the old music player's stored songs and settings
try { if (!localStorage.getItem('m_clean')) { indexedDB.deleteDatabase('mplayer'); ['m_pl', 'm_sel', 'm_mode', 'm_shuf', 'm_cur'].forEach(k => localStorage.removeItem(k)); localStorage.setItem('m_clean', '1'); } } catch (e) {}

export function initMusic(c, updFn, telegramFn) { C = c; upd = updFn; tgOpen = telegramFn; }

const ago = ms => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const npOf = u => { const n = C && C.couple() && C.couple().np; return (n && u && n[u]) || null; };
const live = n => !!(n && n.on && n.t && Date.now() - n.ts < 6 * 36e5); // shows for up to 6 hours, or until stopped
const label = n => (n.a ? n.a + ' – ' : '') + n.t;
const $ = s => D && D.querySelector(s);

export function npLine(uid) { const n = npOf(uid); return live(n) ? '🎵 ' + C.esc(label(n)) : ''; }
export function musicTick() { ensure(); draw(); }
function setOpen(v) { open = v; $('#mpanel').style.display = v ? 'block' : 'none'; $('#mfab').setAttribute('aria-expanded', String(v)); if (v) draw(); }
export function openMusicModal() { ensure(); if (!D) return; setOpen(!open); }

function listen(t, a) {
  t = (t || '').trim().slice(0, 80); a = (a || '').trim().slice(0, 60);
  if (!t) { C.toast && C.toast('What are you listening to?'); return; }
  SONGS = [{ t, a }, ...SONGS.filter(s => !(s.t === t && s.a === a))].slice(0, 30); jset('m_songs', SONGS);
  upd({ [`np.${C.me().uid}`]: { t, a, on: true, ts: Date.now() } }).catch(() => {});
  C.outbox && C.outbox({ kind: 'music', t, a });
  C.toast && C.toast('🎵 Shared');
  draw();
}
function stop() {
  const n = npOf(C.me().uid); if (!n || !n.on) return;
  upd({ [`np.${C.me().uid}`]: { t: n.t, a: n.a || '', on: false, ts: Date.now() } }).catch(() => {});
  C.toast && C.toast('Stopped');
}

function draw() {
  if (!D) return;
  const p = C.pid(), pn = npOf(p), who = p ? C.nameOf(p) : 'Partner', mn = npOf(C.me().uid);
  const f = $('#mfab'); if (f) f.classList.toggle('on', live(mn));
  $('#mpart').innerHTML = `<small class="muted">${C.esc(who)}</small><div style="margin-top:2px">` + (!pn ? '<span class="muted">Nothing shared yet</span>' :
    `<b>${C.esc(pn.t)}</b>${pn.a ? `<div class="muted" style="font-size:13px">${C.esc(pn.a)}</div>` : ''}<div style="font-size:12px;margin-top:2px;color:${live(pn) ? '#1f9d8f' : 'var(--muted)'}">${live(pn) ? '● Listening now' : 'Last listened ' + ago(pn.ts)}</div>`) + '</div>';
  $('#mnow').innerHTML = live(mn) ? `<b>${C.esc(mn.t)}</b>${mn.a ? `<div class="muted" style="font-size:13px">${C.esc(mn.a)}</div>` : ''}` : '<span class="muted">You’re not sharing anything right now</span>';
  $('#mstop').style.display = live(mn) ? '' : 'none';
  $('#msongs').innerHTML = SONGS.slice(0, 12).map((s, i) => `<span style="display:inline-flex;align-items:center;margin:3px 4px 3px 0"><button class="chip" data-pick="${i}" style="max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${C.esc(label(s))}</button><button class="pdel" data-rmsong="${i}" aria-label="Remove from my list" style="padding:0 4px">✕</button></span>`).join('') || '<small class="muted">Songs you share are remembered here, on this phone only.</small>';
}

function ensure() {
  if (D || !C || !C.couple()) return;
  D = document.createElement('div'); D.id = 'mdock';
  D.style.cssText = 'position:fixed;left:12px;bottom:96px;z-index:60;color:var(--ink)';
  D.innerHTML = `<style>#mfab{width:40px;height:40px;border-radius:50%;border:1.5px solid var(--line);background:var(--card);box-shadow:0 2px 8px rgba(0,0,0,.18);font-size:18px;cursor:pointer;padding:0;opacity:.85}#mfab.on{opacity:1;border-color:#1f9d8f}</style>
<div id="mpanel" style="display:none;width:min(300px,calc(100vw - 40px));background:var(--card);border:1.5px solid var(--line);border-radius:18px;padding:12px;margin-bottom:8px;max-height:65vh;overflow:auto;box-shadow:0 4px 14px rgba(0,0,0,.18)">
<b style="font-size:15px">🎵 What we’re listening to</b><div id="mpart" style="padding:8px 0"></div>
<div style="border-top:1px solid var(--line);padding-top:8px"><small class="muted">You</small><div id="mnow" style="margin:2px 0 8px"></div>
<div style="display:grid;gap:6px"><input id="mt" placeholder="Song or what you’re listening to" maxlength="80" aria-label="Song"><input id="ma" placeholder="Artist (optional)" maxlength="60" aria-label="Artist">
<div class="row" style="gap:6px"><button class="btn small" id="mgo">🎵 I’m listening</button><button class="btn ghost small" id="mstop">Stop</button>${(C.apart && C.apart()) ? '' : '<button class="btn ghost small" id="mtg">Telegram</button>'}</div></div>
<p class="muted" style="margin:10px 0 2px;font-size:13px">Tap one of yours to share it again:</p><div id="msongs"></div></div></div>
<button id="mfab" aria-label="Music" aria-expanded="false">🎵</button>`;
  document.body.appendChild(D);
  D.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'mfab') setOpen(!open);
    else if (b.id === 'mgo') { listen($('#mt').value, $('#ma').value); $('#mt').value = $('#ma').value = ''; }
    else if (b.id === 'mstop') stop();
    else if (b.id === 'mtg') tgOpen && tgOpen();
    else if (b.dataset.pick !== undefined) { const s = SONGS[+b.dataset.pick]; if (s) listen(s.t, s.a); }
    else if (b.dataset.rmsong !== undefined) { SONGS.splice(+b.dataset.rmsong, 1); jset('m_songs', SONGS); draw(); }
  };
}
