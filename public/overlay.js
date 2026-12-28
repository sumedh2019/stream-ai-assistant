// Nova OBS overlay — transparent browser source
const $ = id => document.getElementById(id);
let alertTimer = null;
let captionTimer = null;
let tickerTimer = null;

function showAlert(message, style) {
  const el = $('alert');
  $('alertTitle').textContent = style === 'hype' ? 'Hype Alert' : 'Notification';
  $('alertBody').textContent = message;
  el.className = 'alert ' + (style === 'hype' ? 'hype' : '');
  el.hidden = false;
  clearTimeout(alertTimer);
  alertTimer = setTimeout(() => { el.hidden = true; }, 6000);
}

function showCaption(text) {
  const el = $('caption');
  el.textContent = text;
  el.hidden = false;
  $('orb').classList.add('speaking');
  $('status').textContent = 'Speaking';
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => {
    el.hidden = true;
    $('orb').classList.remove('speaking');
    $('status').textContent = 'Online';
  }, 6500);
}

const es = new EventSource('/events');
es.addEventListener('state', e => {
  const s = JSON.parse(e.data);
  $('name').textContent = s.settings.name || 'Nova';
  document.body.dataset.theme = s.settings.theme || 'neon';
});
es.addEventListener('alert', e => {
  const d = JSON.parse(e.data);
  showAlert(d.message, d.style);
});
es.addEventListener('chat', e => {
  const d = JSON.parse(e.data);
  if (d.role === 'assistant') showCaption(d.text);
});
es.addEventListener('twitch_chat', e => {
  const d = JSON.parse(e.data);
  const el = $('chatTicker');
  el.innerHTML = '<b></b> <span></span>';
  el.querySelector('b').textContent = d.user + ':';
  el.querySelector('span').textContent = d.text;
  el.hidden = false;
  clearTimeout(tickerTimer);
  tickerTimer = setTimeout(() => { el.hidden = true; }, 7000);
});
es.addEventListener('twitch_notice', e => {
  const d = JSON.parse(e.data);
  showAlert(`${d.type}: ${d.user}`, 'hype');
});
