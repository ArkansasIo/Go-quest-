'use strict';

const MAX_ROOM_CLIENTS = 8;
const MAX_MESSAGE_BYTES = 8 * 1024;
const MAX_MESSAGES_PER_SECOND = 45;
const roomIdIsValid = room => typeof room === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(room);

class RoomHub {
  constructor() {
    this.rooms = new Map();
  }

  get playerCount() {
    let count = 0;
    for (const room of this.rooms.values()) count += room.size;
    return count;
  }

  join(socket, roomId, account) {
    if (!roomIdIsValid(roomId)) return { ok: false, error: 'Room names may use 1-32 letters, numbers, _ or -.' };
    const peers = this.rooms.get(roomId) || new Set();
    if (peers.size >= MAX_ROOM_CLIENTS) return { ok: false, error: 'That room is full.' };

    const client = { socket, roomId, account, peerId: undefined, hello: undefined, messageWindow: [] };
    peers.add(client);
    this.rooms.set(roomId, peers);
    socket.on('message', data => this.receive(client, data));
    socket.once('close', () => this.leave(client));
    socket.once('error', () => this.leave(client));
    return { ok: true, client };
  }

  leave(client) {
    const peers = this.rooms.get(client.roomId);
    if (!peers?.delete(client)) return;
    if (!peers.size) this.rooms.delete(client.roomId);
    else if (client.peerId) this.broadcast(peers, client, { type: 'message', from: client.peerId, data: JSON.stringify({ t: 'bye' }) });
  }

  closeAll() {
    for (const peers of this.rooms.values()) {
      for (const client of peers) client.socket.close(1001, 'Server shutting down');
    }
    this.rooms.clear();
  }

  receive(client, raw) {
    const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw));
    if (bytes.length > MAX_MESSAGE_BYTES) return client.socket.close(1009, 'Message too large');
    const frame = this.parseFrame(bytes);
    if (!frame) return client.socket.close(1008, 'Invalid message');

    const now = Date.now();
    client.messageWindow = client.messageWindow.filter(time => now - time < 1000);
    if (client.messageWindow.length >= MAX_MESSAGES_PER_SECOND) return client.socket.close(1008, 'Message rate exceeded');
    client.messageWindow.push(now);

    const peers = this.rooms.get(client.roomId);
    if (!peers) return client.socket.close(1008, 'Room is closed');

    if (!client.peerId) {
      const profile = this.profileFrom(frame.data);
      if (!profile) return client.socket.close(1008, 'Send a valid hello before other messages');
      if ([...peers].some(peer => peer !== client && peer.peerId === profile.id)) {
        return client.socket.close(1008, 'That player is already in this room');
      }
      client.peerId = profile.id;
      client.hello = frame.data;
      for (const other of peers) {
        if (other !== client && other.hello) this.send(client, { type: 'message', from: other.peerId, data: other.hello });
      }
      this.broadcast(peers, client, { type: 'message', from: client.peerId, data: frame.data });
      return;
    }

    if (frame.direct) {
      const target = [...peers].find(peer => peer.peerId === frame.to);
      if (target) this.send(target, { type: 'message', from: client.peerId, data: frame.data });
      return;
    }
    if (this.profileFrom(frame.data)) {
      const profile = this.profileFrom(frame.data);
      if (profile.id !== client.peerId) return client.socket.close(1008, 'Player identity cannot change');
      client.hello = frame.data;
    }
    this.broadcast(peers, client, { type: 'message', from: client.peerId, data: frame.data });
  }

  parseFrame(raw) {
    let frame;
    try {
      frame = JSON.parse(raw.toString('utf8'));
    } catch {
      return undefined;
    }
    if (!frame || typeof frame !== 'object' || typeof frame.data !== 'string' ||
        Buffer.byteLength(frame.data, 'utf8') > MAX_MESSAGE_BYTES) return undefined;
    if (frame.type === 'broadcast') return { data: frame.data, direct: false };
    if (frame.type === 'direct' && typeof frame.to === 'string' && frame.to.length <= 64) {
      return { data: frame.data, direct: true, to: frame.to };
    }
    return undefined;
  }

  profileFrom(data) {
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return undefined;
    }
    const profile = message?.t === 'hello' ? message.profile : undefined;
    if (!profile || typeof profile.id !== 'string' || profile.id.length < 1 || profile.id.length > 64 ||
        typeof profile.name !== 'string' || profile.name.length < 1 || profile.name.length > 20) return undefined;
    return profile;
  }

  broadcast(peers, from, envelope) {
    for (const client of peers) if (client !== from) this.send(client, envelope);
  }

  send(client, envelope) {
    if (client.socket.readyState === 1) client.socket.send(JSON.stringify(envelope));
  }
}

module.exports = { MAX_ROOM_CLIENTS, RoomHub, roomIdIsValid };
