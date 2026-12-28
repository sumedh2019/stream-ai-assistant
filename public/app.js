// Nova All-in-One dashboard UI
const $ = id => document.getElementById(id);
const state = {
  settings: { name: 'Nova', voiceName: '', rate: 1.0, theme: 'neon', wakeWordEnabled: true, wakeWordPhrase: 'nova' },
  notes: [], history: [], stats: {}
};

const THEMES = [
  { id: 'neon', label: 'Neon', bg: 'linear-gradient(135deg,#7c5cff,#21d4c2)' },
  { id: 'cozy', label: 'Cozy', bg: 'linear-gradient(135deg,#ff9a6c,#ffd28a)' },
  { id: 'retro', label: 'Retro', bg: 'linear-gradient(135deg,#ff5c8a,#ffd166)' },
  { id: 'scifi', label: 'Sci-Fi', bg: 'linear-gradient(135deg,#00d9ff,#7cffcb)' },
  { id: 'anime', label: 'Anime', bg: 'linear-gradient(135deg,#ff77c8,#8be9ff)' },
  { id: 'hype', label: 'Hype', bg: 'linear-gradient(135deg,#ff2e7e,#ffbe0b)' }
];

let recognition = null;
let listening = false;
let wakeMode = false;
let voices = [];
let lastSpokenText = '';

// ---------- Helpers ----------
async function post(url, body) {
  const res = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

function addMessage(role, text) {
  const box = $('messages');
  const el = document.createElement('div');
  el.className = 'msg ' + role;
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = role === 'user' ? 'You' : state.settings.name;
  el.appendChild(who);
  el.appendChild(document.createTextNode(text));
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
  while (box.children.length > 120) box.removeChild(box.firstChild);
}

function renderNotes() {
  const ul = $('notes');
  ul.innerHTML = '';
  if (!state.notes.length) { ul.innerHTML = '<li>No notes yet.</li>'; return; }
  for (const n of state.notes.slice().reverse()) {
    const li = document.createElement('li');
    li.textContent = n.text;
    ul.appendChild(li);
  }
}

function renderThemes() {
  const wrap = $('themes');
  wrap.innerHTML = '';
  for (const t of THEMES) {
    const el = document.createElement('div');
    el.className = 'theme-card' + (state.settings.theme === t.id ? ' active' : '');
    el.style.background = t.bg;
    el.textContent = t.label;
    el.onclick = () => post('/api/settings', { settings: { theme: t.id } });
    wrap.appendChild(el);
  }
}

function renderStats() {
  const s = state.stats || {};
  const map = [
    ['messages', 'Messages'], ['alerts', 'Alerts'], ['reminders', 'Reminders'],
    ['twitchChat', 'Twitch lines'], ['notes', 'Notes'], ['commands', 'Commands']
  ];
  $('stats').innerHTML = '';
  for (const [k, label] of map) {
    const val = k === 'notes' ? state.notes.length : (s[k] || 0);
    const div = document.createElement('div');
    div.className = 'stat';
    const b = document.createElement('b'); b.textContent = val;
    const sp = document.createElement('span'); sp.textContent = label;
    div.appendChild(b); div.appendChild(sp);
    $('stats').appendChild(div);
  }
}

function applyState(s) {
  if (s.settings) Object.assign(state.settings, s.settings);
  if (s.notes) state.notes = s.notes;
  if (s.history) state.history = s.history;
  if (s.stats) state.stats = s.stats;

  $('brandName').textContent = state.settings.name || 'Nova';
  document.title = `${state.settings.name || 'Nova'} — Stream AI`;
  document.body.dataset.theme = state.settings.theme || 'neon';
  $('rate').value = state.settings.rate || 1;
  $('rateVal').textContent = Number(state.settings.rate || 1).toFixed(1);
  $('pitch').value = state.settings.pitch || 1;
  $('pitchVal').textContent = Number(state.settings.pitch || 1).toFixed(1);
  $('wakeEnabled').checked = !!state.settings.wakeWordEnabled;
  $('wakePhrase').value = state.settings.wakeWordPhrase || 'nova';
  $('localSttUrl').value = state.settings.localSttUrl || '';
  $('twitchReply').checked = state.settings.twitchReply !== false;
  if (state.settings.voiceName) $('voiceSelect').value = state.settings.voiceName;

  renderNotes();
  renderThemes();
  renderStats();
  loadMusicList();
}

// ---------- Voice Output ----------
function loadVoices() {
  voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const sel = $('voiceSelect');
  const prev = state.settings.voiceName || sel.value;
  sel.innerHTML = '';
  voices.forEach(v => {
    const o = document.createElement('option');
    o.value = v.name; o.textContent = `${v.name} (${v.lang})`;
    sel.appendChild(o);
  });
  if (prev && voices.some(v => v.name === prev)) sel.value = prev;
}

function speak(text) {
  if (!window.speechSynthesis || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const chosen = voices.find(v => v.name === ($('voiceSelect').value || state.settings.voiceName));
  if (chosen) u.voice = chosen;
  u.rate = Number($('rate').value) || 1;
  u.pitch = Number($('pitch').value) || 1;
  speechSynthesis.speak(u);
}

// ---------- Alerts & Chat ----------
function showToast(message, style = 'info') {
  const stack = $('alertStack');
  const el = document.createElement('div');
  el.className = 'toast ' + style;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 5500);
}

async function send(text) {
  text = String(text || '').trim();
  if (!text) return;
  addMessage('user', text);
  $('input').value = '';
  const data = await post('/api/chat', { text });
  // Reply is delivered over SSE; only show locally if SSE didn't deliver it
  if (data.reply) {
    setTimeout(() => {
      const last = $('messages').lastElementChild;
      if (last && last.textContent.includes(data.reply) && last.classList.contains('assistant')) return;
      addMessage('assistant', data.reply);
      if (data.speak !== false) speak(data.reply);
    }, 600);
  }
}

// ---------- Voice Input & Wake Word ----------
function setListening(on) {
  listening = on;
  $('micBtn').classList.toggle('active', on);
  $('micBtn').textContent = on ? '🛑 Stop' : '🎤 Talk';
  $('orb').classList.toggle('listening', on);
}

function restartRecognition() {
  if (!recognition) return;
  try { recognition.stop(); } catch {}
  setTimeout(() => {
    if (!wakeMode) return;
    try { recognition.start(); } catch {}
  }, 250);
}

function handleTranscript(transcript) {
  if (wakeMode && !PTT_ACTIVE) {
    const phrase = (state.settings.wakeWordPhrase || 'nova').toLowerCase();
    const lower = transcript.toLowerCase();
    const idx = lower.indexOf(phrase);
    if (idx === -1) return; // ignore background speech
    let rest = transcript.slice(idx + phrase.length).replace(/^[,:\s]+/, '');
    if (!rest) { speak('Yes?'); return; }
    PTT_ACTIVE = true;
    send(rest).finally(() => { PTT_ACTIVE = false; restartRecognition(); });
  } else {
    PTT_ACTIVE = false;
    send(transcript);
  }
}

let PTT_ACTIVE = false;
function setupSpeechRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    $('voiceHint').textContent = 'Voice input needs Chrome or Edge (typing works everywhere)';
    $('micBtn').disabled = true;
    $('wakeEnabled').disabled = true;
    return;
  }
  recognition = new SR();
  recognition.lang = navigator.language || 'en-US';
  recognition.interimResults = false;
  recognition.continuous = true;
  recognition.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) handleTranscript(e.results[i][0].transcript);
    }
  };
  recognition.onerror = e => {
    if (e.error === 'not-allowed') {
      $('status').textContent = 'Mic blocked';
      wakeMode = false;
      setListening(false);
    }
  };
  recognition.onend = () => {
    if (wakeMode) {
      try { recognition.start(); } catch {}
    } else setListening(false);
  };
  $('voiceHint').textContent = 'Click Talk to speak, or say “Nova …” when wake word is on';
}

// ---------- SSE Real-time ----------
function connectEvents() {
  const es = new EventSource('/events');
  es.onopen = () => { $('status').textContent = '● Connected'; };
  es.onerror = () => { $('status').textContent = '○ Reconnecting…'; };
  es.addEventListener('state', e => applyState(JSON.parse(e.data)));

  es.addEventListener('chat', e => {
    const d = JSON.parse(e.data);
    if (d.role !== 'assistant') return;
    const last = $('messages').lastElementChild;
    if (last && last.classList.contains('assistant') && last.textContent.endsWith(d.text)) return;
    addMessage('assistant', d.text);
    lastSpokenText = d.text;
    if (d.speak !== false) speak(d.text);
  });

  es.addEventListener('alert', e => {
    const d = JSON.parse(e.data);
    showToast(d.message, d.style);
  });

  es.addEventListener('obs_status', e => {
    const d = JSON.parse(e.data);
    $('obsStatus').textContent = d.connected ? (d.authenticated === false ? 'Handshake…' : 'Connected') : (d.error ? 'Error: ' + d.error : 'Disconnected');
    const wrap = $('scenes');
    wrap.innerHTML = '';
    if (d.scenes && d.scenes.length) {
      d.scenes.forEach(sc => {
        const b = document.createElement('button');
        b.className = 'scene-btn';
        b.textContent = sc;
        b.onclick = () => post('/api/obs/scene', { scene: sc }).then(r => {
          if (r.error) showToast(r.error, 'hype');
        });
        wrap.appendChild(b);
      });
    } else wrap.innerHTML = '<span class="small">Connect OBS in Settings to load scenes.</span>';
  });

  es.addEventListener('twitch_status', e => {
    const d = JSON.parse(e.data);
    $('twitchStatus').textContent = d.connected ? `Live in #${d.channel}` : (d.error ? d.error : 'Disconnected');
  });

  es.addEventListener('twitch_chat', e => {
    const d = JSON.parse(e.data);
    appendTwitchLine(d.user, d.text, false);
  });

  es.addEventListener('twitch_notice', e => {
    const d = JSON.parse(e.data);
    appendTwitchLine('★ ' + d.type, `${d.user} ${d.text || ''}`, true);
  });

  es.addEventListener('control', e => {
    const d = JSON.parse(e.data);
    if (d.action === 'mute') {
      wakeMode = false; PTT_ACTIVE = false;
      if (recognition) recognition.stop();
      setListening(false);
    } else if (d.action === 'unmute' || d.action === 'start_listening') {
      startPTT();
    } else if (d.action === 'play') $('audioPlayer').play().catch(() => {});
    else if (d.action === 'pause') $('audioPlayer').pause();
    else if (d.action === 'next_track') nextTrack();
  });
}

function appendTwitchLine(user, text, notice) {
  const feed = $('twitchFeed');
  if (feed.querySelector('.small') && feed.children.length <= 1) feed.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'chat-line' + (notice ? ' notice' : '');
  const b = document.createElement('span');
  b.className = 'user'; b.textContent = user + ':';
  div.appendChild(b);
  div.appendChild(document.createTextNode(text));
  feed.appendChild(div);
  while (feed.children.length > 150) feed.removeChild(feed.firstChild);
  feed.scrollTop = feed.scrollHeight;
}

function startPTT() {
  if (!recognition) return;
  wakeMode = false;
  PTT_ACTIVE = true;
  try { recognition.stop(); } catch {}
  setTimeout(() => {
    try { recognition.start(); setListening(true); } catch {}
  }, 150);
}

// ---------- Music ----------
let tracks = [];
let currentTrack = 0;
function loadMusicList() {
  fetch('/api/status').then(r => r.json()).then(s => {
    tracks = s.music || [];
    const ul = $('tracklist');
    ul.innerHTML = '';
    if (!tracks.length) ul.innerHTML = '<li><span>No audio files in music/ yet.</span></li>';
    tracks.forEach((t, i) => {
      const li = document.createElement('li');
      const sp = document.createElement('span'); sp.textContent = t;
      const btn = document.createElement('button'); btn.textContent = 'Play';
      btn.onclick = () => playTrack(i);
      li.appendChild(sp); li.appendChild(btn);
      ul.appendChild(li);
    });
  });
}
function playTrack(i) {
  if (!tracks.length) return;
  currentTrack = ((i % tracks.length) + tracks.length) % tracks.length;
  const audio = $('audioPlayer');
  audio.src = '/music/' + encodeURIComponent(tracks[currentTrack]);
  audio.play().catch(() => showToast('Put audio files in the music/ folder first.', 'hype'));
}
function nextTrack() { playTrack(currentTrack + 1); }

// ---------- Tabs ----------
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tabview').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    $('tab-' + btn.dataset.tab).classList.add('active');
  });
});

// ---------- Wiring ----------
$('sendBtn').addEventListener('click', () => send($('input').value));
$('input').addEventListener('keydown', e => { if (e.key === 'Enter') send($('input').value); });

$('micBtn').addEventListener('click', () => {
  if (!recognition) return;
  if (wakeMode) { wakeMode = false; try { recognition.stop(); } catch {} setListening(false); return; }
  if (listening && PTT_ACTIVE) { PTT_ACTIVE = false; recognition.stop(); setListening(false); return; }
  startPTT();
});

document.querySelectorAll('.chip').forEach(btn => btn.addEventListener('click', () => send(btn.dataset.cmd)));
document.querySelectorAll('[data-alert]').forEach(btn => btn.addEventListener('click', () => post('/api/alert', { message: btn.dataset.alert, style: 'hype' })));

$('wakeEnabled').addEventListener('change', () => {
  const on = $('wakeEnabled').checked;
  post('/api/settings', { settings: { wakeWordEnabled: on } });
  if (on) {
    wakeMode = true;
    try { recognition.start(); setListening(true); } catch {}
  } else {
    wakeMode = false; try { recognition.stop(); } catch {} setListening(false);
  }
});

$('wakePhrase').addEventListener('change', () => post('/api/settings', { settings: { wakeWordPhrase: $('wakePhrase').value.trim().toLowerCase() || 'nova' } }));
$('localSttUrl').addEventListener('change', () => post('/api/settings', { settings: { localSttUrl: $('localSttUrl').value.trim() } }));
$('twitchReply').addEventListener('change', () => post('/api/settings', { settings: { twitchReply: $('twitchReply').checked } }));

$('pitch').addEventListener('change', () => {
  $('pitchVal').textContent = Number($('pitch').value).toFixed(1);
  post('/api/settings', { settings: { pitch: Number($('pitch').value) } });
});
$('pitch').addEventListener('input', () => { $('pitchVal').textContent = Number($('pitch').value).toFixed(1); });
$('nextVoice').addEventListener('click', () => {
  if (!voices.length) loadVoices();
  const sel = $('voiceSelect');
  const idx = voices.findIndex(v => v.name === sel.value);
  const next = voices[(idx + 1) % voices.length];
  if (next) {
    sel.value = next.name;
    post('/api/settings', { settings: { voiceName: next.name } });
    speak(`Voice switched to ${next.name}.`);
  }
});
$('speakTest').addEventListener('click', () => speak(`Hello chat, ${state.settings.name} is online and ready.`));
$('stopSpeak').addEventListener('click', () => speechSynthesis.cancel());
$('rate').addEventListener('change', () => post('/api/settings', { settings: { rate: Number($('rate').value) } }));
$('voiceSelect').addEventListener('change', () => post('/api/settings', { settings: { voiceName: $('voiceSelect').value } }));
$('clearNotes').addEventListener('click', () => fetch('/api/notes', { method: 'DELETE' }));

$('sendInfoAlert').addEventListener('click', () => {
  post('/api/alert', { message: $('alertInput').value.trim(), style: 'info' });
});
$('sendHypeAlert').addEventListener('click', () => {
  post('/api/alert', { message: $('alertInput').value.trim() || 'Hype in chat!', style: 'hype' });
});
$('obsReconnect').addEventListener('click', () => post('/api/integrations/reconnect', {}));

$('twitchSend').addEventListener('click', () => {
  const msg = $('twitchInput').value.trim();
  if (msg) { send('twitch ' + msg); $('twitchInput').value = ''; }
});

$('musicRefresh').addEventListener('click', loadMusicList);
$('musicPlay').addEventListener('click', () => playTrack(currentTrack));
$('musicPause').addEventListener('click', () => $('audioPlayer').pause());
$('audioPlayer').addEventListener('ended', nextTrack);

// Settings modal
$('settingsBtn').addEventListener('click', () => {
  const s = state.settings;
  $('setName').value = s.name || 'Nova';
  $('setApiUrl').value = s.onlineApiUrl || '';
  $('setModel').value = s.onlineModel || '';
  $('setObsEnabled').checked = !!s.obsEnabled;
  $('setObsHost').value = s.obsHost || '127.0.0.1';
  $('setObsPort').value = s.obsPort || 4455;
  $('setTwitchEnabled').checked = !!s.twitchEnabled;
  $('setTwitchUsername').value = s.twitchUsername || '';
  $('setTwitchChannel').value = s.twitchChannel || '';
  $('setApiKey').value = ''; $('setObsPassword').value = ''; $('setTwitchToken').value = '';
  $('setApiKey').placeholder = s.onlineApiKey === '********' ? 'Saved (leave blank to keep)' : 'sk-...';
  $('setObsPassword').placeholder = s.obsPassword === '********' ? 'Saved (leave blank to keep)' : 'Password (optional)';
  $('setTwitchToken').placeholder = s.twitchToken === '********' ? 'Saved (leave blank to keep)' : 'oauth:...';
  $('settingsModal').hidden = false;
});
$('closeSettings').addEventListener('click', () => { $('settingsModal').hidden = true; });

$('saveSettings').addEventListener('click', async () => {
  const settings = {
    name: $('setName').value.trim() || 'Nova',
    onlineApiUrl: $('setApiUrl').value.trim(),
    onlineModel: $('setModel').value.trim() || 'gpt-4o-mini',
    obsEnabled: $('setObsEnabled').checked,
    obsHost: $('setObsHost').value.trim() || '127.0.0.1',
    obsPort: Number($('setObsPort').value) || 4455,
    twitchEnabled: $('setTwitchEnabled').checked,
    twitchUsername: $('setTwitchUsername').value.trim(),
    twitchChannel: $('setTwitchChannel').value.trim()
  };
  if ($('setApiKey').value.trim()) settings.onlineApiKey = $('setApiKey').value.trim();
  if ($('setObsPassword').value.trim()) settings.obsPassword = $('setObsPassword').value.trim();
  if ($('setTwitchToken').value.trim()) settings.twitchToken = $('setTwitchToken').value.trim();
  applyState(await post('/api/settings', { settings }));
  $('settingsModal').hidden = true;
});
$('reconnectAll').addEventListener('click', () => post('/api/integrations/reconnect', {}));

// Init
$('overlayUrl').textContent = location.origin + '/overlay.html';
setupSpeechRecognition();
if (window.speechSynthesis) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}
fetch('/api/state').then(r => r.json()).then(s => {
  applyState(s);
  s.history.slice(-20).forEach(h => addMessage(h.role, h.text));
});
connectEvents();
