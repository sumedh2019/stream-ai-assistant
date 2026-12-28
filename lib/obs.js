// Minimal OBS WebSocket v5 client using only Node built-ins (net + crypto).
// No npm dependencies required.

const net = require('net');
const crypto = require('crypto');
const { EventEmitter } = require('events');

function encodeFrame(payload, opcode = 0x1) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | len; // masked
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  const mask = crypto.randomBytes(4);
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) masked[i] = data[i] ^ mask[i & 3];
  return Buffer.concat([header, mask, masked]);
}

function sha256b64(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('base64');
}

class ObsClient extends EventEmitter {
  constructor() {
    super();
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.connected = false;
    this.authenticated = false;
    this.pending = new Map();
    this.reqId = 1;
    this.config = null;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.sceneList = [];
  }

  connect(config) {
    this.disconnect(true);
    this.config = {
      host: config.host || '127.0.0.1',
      port: Number(config.port) || 4455,
      password: config.password || ''
    };
    this._open();
  }

  _open() {
    if (!this.config) return;
    const { host, port } = this.config;
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect({ host, port }, () => {
      const req =
        `GET / HTTP/1.1\r\n` +
        `Host: ${host}:${port}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\n` +
        `Sec-WebSocket-Version: 13\r\n\r\n`;
      sock.write(req);
    });
    this.socket = sock;
    this.buffer = Buffer.alloc(0);
    this.connected = false;
    this.authenticated = false;

    sock.on('data', chunk => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      if (!this.connected) {
        const idx = this.buffer.indexOf('\r\n\r\n');
        if (idx === -1) return;
        const head = this.buffer.slice(0, idx).toString('utf8');
        this.buffer = this.buffer.slice(idx + 4);
        if (!/101/.test(head.split('\r\n')[0])) {
          this.emit('error', new Error('OBS WebSocket handshake failed'));
          sock.destroy();
          return;
        }
        this.connected = true;
        this.emit('connected');
      }
      this._drainFrames();
    });

    sock.on('error', err => this.emit('error', err));
    sock.on('close', () => {
      this.connected = false;
      this.authenticated = false;
      this.emit('disconnected');
      clearInterval(this.pingTimer);
      for (const [, p] of this.pending) p.reject(new Error('OBS disconnected'));
      this.pending.clear();
      if (this.config && !this._manualClose) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this._open(), 5000);
      }
    });
  }

  _drainFrames() {
    while (this.socket && this.buffer.length >= 2) {
      const b0 = this.buffer[0], b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2); offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2)); offset = 10;
      }
      const maskBytes = masked ? 4 : 0;
      if (this.buffer.length < offset + maskBytes + len) return;
      let payload = this.buffer.slice(offset + maskBytes, offset + maskBytes + len);
      if (masked) {
        const mask = this.buffer.slice(offset, offset + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      this.buffer = this.buffer.slice(offset + maskBytes + len);

      if (opcode === 0x9) {
        this.socket.write(encodeFrame(payload, 0xA)); // pong
      } else if (opcode === 0x1) {
        try { this._handleMessage(JSON.parse(payload.toString('utf8'))); } catch {}
      } else if (opcode === 0x8) {
        this.socket.end();
      }
    }
  }

  _send(obj) {
    if (!this.socket || !this.connected) return;
    this.socket.write(encodeFrame(JSON.stringify(obj)));
  }

  async _handleMessage(msg) {
    const { op, d } = msg;
    if (op === 0) {
      // Hello
      let auth;
      if (d.authentication) {
        const secret = sha256b64((this.config.password || '') + d.authentication.salt);
        auth = sha256b64(secret + d.authentication.challenge);
      }
      this._send({ op: 1, d: { rpcVersion: 1, ...(auth ? { authentication: auth } : {}) } });
    } else if (op === 2) {
      // Identified
      this.authenticated = true;
      this.emit('identified');
      this.pingTimer = setInterval(() => this._send({ op: 9, d: {} }), 25000);
      try {
        const res = await this.request('GetSceneList');
        this.sceneList = (res.scenes || []).map(s => s.sceneName);
        this.emit('scenes', this.sceneList);
      } catch {}
    } else if (op === 5) {
      this.emit('event', d);
    } else if (op === 7) {
      const p = this.pending.get(d.requestId);
      if (!p) return;
      this.pending.delete(d.requestId);
      if (d.requestStatus && !d.requestStatus.result) {
        p.reject(new Error(d.requestStatus.comment || `OBS error ${d.requestStatus.code}`));
      } else p.resolve(d.responseData || {});
    }
  }

  request(requestType, requestData = {}) {
    return new Promise((resolve, reject) => {
      if (!this.authenticated) return reject(new Error('OBS not connected/identified'));
      const requestId = String(this.reqId++);
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error('OBS request timeout'));
      }, 8000);
      this.pending.set(requestId, {
        resolve: v => { clearTimeout(timer); resolve(v); },
        reject: e => { clearTimeout(timer); reject(e); }
      });
      this._send({ op: 6, d: { requestType, requestId, requestData } });
    });
  }

  async setScene(sceneName) {
    return this.request('SetCurrentProgramScene', { sceneName });
  }

  async triggerHotkey(hotkeyName) {
    return this.request('TriggerHotkeyByName', { hotkeyName });
  }

  async setSourceVisibility(sourceName, visible) {
    return this.request('SetSourceEnabled', { sourceName, enabled: !!visible });
  }

  disconnect(silent = false) {
    this._manualClose = !silent;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    if (this.socket) {
      try { this.socket.destroy(); } catch {}
      this.socket = null;
    }
    this.connected = false;
    this.authenticated = false;
    if (!silent) this.emit('disconnected');
  }
}

module.exports = { ObsClient };
