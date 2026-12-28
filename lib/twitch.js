// Minimal Twitch IRC (TLS) chat client using only Node built-ins.
// Connects to irc.chat.twitch.tv:6697 with an OAuth token.

const tls = require('tls');
const { EventEmitter } = require('events');

class TwitchClient extends EventEmitter {
  constructor() {
    super();
    this.socket = null;
    this.config = null;
    this.connected = false;
    this.buffer = '';
    this.reconnectTimer = null;
    this._manualClose = false;
  }

  connect(config) {
    this.disconnect(true);
    this.config = {
      username: (config.username || '').trim().toLowerCase(),
      token: (config.token || '').trim().replace(/^oauth:/i, ''),
      channel: (config.channel || '').trim().toLowerCase().replace(/^#/, '')
    };
    if (!this.config.username || !this.config.token || !this.config.channel) {
      this.emit('error', new Error('Twitch username, OAuth token and channel are required'));
      return;
    }
    this._open();
  }

  _open() {
    if (!this.config) return;
    const { username, token, channel } = this.config;
    const sock = tls.connect({ host: 'irc.chat.twitch.tv', port: 6697, servername: 'irc.chat.twitch.tv' }, () => {
      sock.write(
        `CAP REQ :twitch.tv/tags twitch.tv/commands\r\n` +
        `PASS oauth:${token}\r\n` +
        `NICK ${username}\r\n` +
        `JOIN #${channel}\r\n`
      );
    });
    this.socket = sock;
    this.buffer = '';
    this.connected = false;
    sock.setEncoding('utf8');

    sock.on('data', chunk => {
      this.buffer += chunk;
      const lines = this.buffer.split('\r\n');
      this.buffer = lines.pop() || '';
      for (const line of lines) this._handleLine(line);
    });

    sock.on('secureConnect', () => {
      this.connected = true;
      this.emit('connected');
    });
    sock.on('error', err => this.emit('error', err));
    sock.on('close', () => {
      this.connected = false;
      this.emit('disconnected');
      if (this.config && !this._manualClose) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this._open(), 8000);
      }
    });
  }

  _handleLine(line) {
    if (!line) return;
    if (line.startsWith('PING')) {
      this.socket?.write('PONG :tmi.twitch.tv\r\n');
      return;
    }
    if (line.includes(' 001 ') || line.includes(' 366 ')) {
      this.emit('joined', this.config.channel);
      return;
    }
    if (line.includes('Login authentication failed')) {
      this.emit('error', new Error('Twitch login failed — check OAuth token'));
      this.disconnect(true);
      return;
    }

    // Parse IRCv3 tags
    let tags = {};
    let rest = line;
    if (rest.startsWith('@')) {
      const sp = rest.indexOf(' ');
      const tagStr = rest.slice(1, sp);
      rest = rest.slice(sp + 1);
      for (const t of tagStr.split(';')) {
        const [k, v] = t.split('=');
        tags[k] = v;
      }
    }

    const privmsg = rest.match(/:([^!]+)![^ ]+ PRIVMSG #(\w+) :([\s\S]*)/);
    if (privmsg) {
      this.emit('chat', {
        user: privmsg[1],
        text: privmsg[3],
        mod: tags.mod === '1' || (tags.badges || '').includes('moderator/'),
        subscriber: tags.subscriber === '1' || tags.badges?.includes('subscriber'),
        badges: tags.badges || '',
        color: tags.color || '#a970ff',
        at: new Date().toISOString()
      });
      return;
    }

    const usernotice = rest.match(/:([^!]+)![^ ]+ USERNOTICE #(\w+)(?:\s*:([\s\S]*))?/);
    if (usernotice) {
      this.emit('notice', {
        user: tags.displayName || usernotice[1],
        type: tags['msg-id'] || 'notice',
        text: usernotice[3] || '',
        at: new Date().toISOString()
      });
    }
  }

  sendMessage(text) {
    if (!this.socket || !this.connected || !this.config) return false;
    this.socket.write(`PRIVMSG #${this.config.channel} :${String(text).slice(0, 450)}\r\n`);
    return true;
  }

  disconnect(silent = false) {
    this._manualClose = !silent;
    clearTimeout(this.reconnectTimer);
    if (this.socket) {
      try { this.socket.end(); } catch {}
      this.socket = null;
    }
    this.connected = false;
    if (!silent) this.emit('disconnected');
  }
}

module.exports = { TwitchClient };
