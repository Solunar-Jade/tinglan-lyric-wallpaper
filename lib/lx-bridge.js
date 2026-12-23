'use strict';

/**
 * 洛雪音乐「开放 API」桥接（主进程）
 * - 订阅 /subscribe-player-status（SSE），自动重连
 * - 保留最近一份字段快照，供渲染进程启动时补齐状态
 * - 提供 /status、/lyric-all 等只读请求
 */
const http = require('http');
const { EventEmitter } = require('events');

const SSE_FILTER = [
  'status',
  'name',
  'singer',
  'albumName',
  'duration',
  'progress',
  'playbackRate',
  'lyricLineText',
];

const LOCAL_HOST = '127.0.0.1';

class LxBridge extends EventEmitter {
  constructor(port = 23330) {
    super();
    this.port = Number(port) || 23330;
    this.running = false;
    this.connected = false;
    this.lastError = '';
    this.everConnected = false;
    this.snapshot = {};
    this._req = null;
    this._res = null;
    this._retryTimer = null;
    this._gen = 0;
    this._statusAnnounced = false;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._connectSSE();
  }

  stop() {
    this.running = false;
    clearTimeout(this._retryTimer);
    this._retryTimer = null;
    this._gen += 1;
    this._destroyStream();
    this._setConnected(false);
  }

  setPort(port) {
    const next = Number(port) || 23330;
    if (next === this.port) return;
    const wasRunning = this.running;
    this.stop();
    this.port = next;
    this.snapshot = {};
    this.lastError = '';
    this.everConnected = false;
    this._statusAnnounced = false;
    if (wasRunning) this.start();
  }

  status() {
    return {
      connected: this.connected,
      port: this.port,
      error: this.lastError,
    };
  }

  _destroyStream() {
    if (this._req) {
      this._req.removeAllListeners();
      this._req.on('error', () => {});
      this._req.destroy();
      this._req = null;
    }
    if (this._res) {
      this._res.removeAllListeners();
      this._res.on('error', () => {});
      this._res.destroy();
      this._res = null;
    }
  }

  _setConnected(value, reason = '') {
    const next = !!value;
    const reasonChanged = !!reason && reason !== this.lastError;
    if (next) {
      this.lastError = '';
    } else if (reason) {
      this.lastError = reason;
    }
    const changed = this.connected !== next;
    this.connected = next;
    if (next) this.everConnected = true;
    if (changed || reasonChanged || !this._statusAnnounced) {
      this._statusAnnounced = true;
      this.emit('status', this.status());
    }
  }

  _connectSSE() {
    if (!this.running) return;
    clearTimeout(this._retryTimer);
    this._gen += 1;
    const gen = this._gen;
    this._destroyStream();

    const path = `/subscribe-player-status?filter=${SSE_FILTER.join(',')}`;
    let req;
    try {
      req = http.get(
        {
          host: LOCAL_HOST,
          port: this.port,
          path,
          headers: { Accept: 'text/event-stream', 'Cache-Control': 'no-cache' },
        },
        (res) => {
          if (gen !== this._gen) {
            res.resume();
            return;
          }
          if (res.statusCode !== 200) {
            res.resume();
            this._handleDisconnect(`HTTP ${res.statusCode}`, gen);
            return;
          }
          this._res = res;
          this._setConnected(true);
          res.setEncoding('utf8');
          let buffer = '';
          let eventName = 'message';
          let dataLines = [];

          const flush = () => {
            if (!dataLines.length) {
              eventName = 'message';
              return;
            }
            const raw = dataLines.join('\n');
            let data = raw;
            try {
              data = JSON.parse(raw);
            } catch (_) {
              /* 保留原始字符串 */
            }
            const currentEvent = eventName;
            eventName = 'message';
            dataLines = [];
            this.snapshot[currentEvent] = data;
            this.emit('event', { event: currentEvent, data });
          };

          res.on('data', (chunk) => {
            if (gen !== this._gen) return;
            buffer += chunk;
            let idx;
            while ((idx = buffer.indexOf('\n')) >= 0) {
              let line = buffer.slice(0, idx);
              buffer = buffer.slice(idx + 1);
              if (line.endsWith('\r')) line = line.slice(0, -1);
              if (line === '') {
                flush();
              } else if (line.startsWith(':')) {
                // 注释 / 心跳
              } else if (line.startsWith('event:')) {
                eventName = line.slice(6).trim() || 'message';
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).replace(/^ /, ''));
              }
            }
          });
          res.on('end', () => this._handleDisconnect('stream-ended', gen));
          res.on('error', (err) => this._handleDisconnect(err.code || err.message, gen));
        },
      );
    } catch (err) {
      this._handleDisconnect(err.code || err.message, gen);
      return;
    }

    this._req = req;
    req.setTimeout(0);
    req.on('error', (err) => this._handleDisconnect(err.code || err.message, gen));
  }

  _handleDisconnect(reason, gen) {
    if (gen !== this._gen || !this.running) return;
    this._gen += 1;
    this._destroyStream();
    this._setConnected(false, reason);
    clearTimeout(this._retryTimer);
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      if (this.running) this._connectSSE();
    }, 1500);
  }

  /**
   * 发起一次本地 API 请求；成功返回原始文本，失败抛出带 code 的错误
   */
  request(path, { timeout = 3500 } = {}) {
    return new Promise((resolve, reject) => {
      if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
        const err = new Error('非法接口路径');
        err.code = 'EINVALIDPATH';
        reject(err);
        return;
      }
      let settled = false;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn(value);
      };
      const req = http.get(
        {
          host: LOCAL_HOST,
          port: this.port,
          path,
          headers: { Accept: 'application/json, text/plain, */*' },
        },
        (res) => {
          res.setEncoding('utf8');
          let body = '';
          res.on('data', (chunk) => {
            body += chunk;
            if (body.length > 2 * 1024 * 1024) {
              req.destroy();
              const err = new Error('响应过大');
              err.code = 'ETOOLARGE';
              finish(reject, err);
            }
          });
          res.on('end', () => {
            if (res.statusCode < 200 || res.statusCode >= 300) {
              const err = new Error(`HTTP ${res.statusCode}`);
              err.code = `HTTP_${res.statusCode}`;
              err.status = res.statusCode;
              finish(reject, err);
              return;
            }
            finish(resolve, body);
          });
          res.on('error', (err) => finish(reject, err));
        },
      );
      req.on('error', (err) => finish(reject, err));
      const timer = setTimeout(() => {
        req.destroy();
        const err = new Error('请求超时');
        err.code = 'ETIMEDOUT';
        finish(reject, err);
      }, timeout);
    });
  }
}

module.exports = { LxBridge, SSE_FILTER };
