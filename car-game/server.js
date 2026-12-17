'use strict';

// Dependency-free static server + tiny WebSocket room relay for local/LAN games.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const root = __dirname;
const rooms = new Map();
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function frame(text) {
  const data = Buffer.from(text);
  if (data.length < 126) return Buffer.concat([Buffer.from([0x81, data.length]), data]);
  if (data.length < 65536) {
    const header = Buffer.alloc(4); header[0] = 0x81; header[1] = 126; header.writeUInt16BE(data.length, 2);
    return Buffer.concat([header, data]);
  }
  const header = Buffer.alloc(10); header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(data.length), 2);
  return Buffer.concat([header, data]);
}
function tell(client, message) { if (!client.destroyed) client.write(frame(JSON.stringify(message))); }
function broadcast(room, sender, message) {
  for (const client of rooms.get(room) || []) if (client !== sender) tell(client, message);
}
function remove(client) {
  if (!client.room) return;
  const peers = rooms.get(client.room) || [];
  rooms.set(client.room, peers.filter(peer => peer !== client));
  if (!rooms.get(client.room).length) rooms.delete(client.room);
  else broadcast(client.room, client, { type: 'status', text: 'Your friend left the room.' });
}
function parseFrames(client, chunk) {
  client.buffer = Buffer.concat([client.buffer || Buffer.alloc(0), chunk]);
  while (client.buffer.length >= 2) {
    const first = client.buffer[0], second = client.buffer[1];
    let length = second & 127, offset = 2;
    if (length === 126) { if (client.buffer.length < 4) return; length = client.buffer.readUInt16BE(2); offset = 4; }
    else if (length === 127) { if (client.buffer.length < 10) return; length = Number(client.buffer.readBigUInt64BE(2)); offset = 10; }
    if (!(second & 128) || client.buffer.length < offset + 4 + length) { client.destroy(); return; }
    const mask = client.buffer.subarray(offset, offset + 4);
    const body = client.buffer.subarray(offset + 4, offset + 4 + length);
    client.buffer = client.buffer.subarray(offset + 4 + length);
    if ((first & 15) === 8) { client.end(); return; }
    if ((first & 15) !== 1) continue;
    for (let i = 0; i < body.length; i++) body[i] ^= mask[i % 4];
    let message; try { message = JSON.parse(body.toString()); } catch (_) { continue; }
    if (message.type === 'join') {
      const room = String(message.room || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'shadow-room';
      const peers = rooms.get(room) || [];
      const intent = message.intent === 'create' ? 'create' : 'join';
      if (intent === 'create' && peers.length) {
        tell(client, { type: 'status', text: 'That room code is already in use. Choose Join Room instead.' });
        continue;
      }
      if (intent === 'join' && peers.length !== 1) {
        tell(client, { type: 'status', text: peers.length ? 'That room is full.' : 'Room not found. Ask the host to create and start it first.' });
        continue;
      }
      client.room = room; client.role = intent === 'create' ? 'host' : 'guest'; peers.push(client); rooms.set(room, peers);
      tell(client, { type: 'role', role: client.role });
      if (peers.length === 2) broadcast(room, client, { type: 'status', text: 'Friend connected — match is live.' });
    } else if (client.room && (message.type === 'input' || message.type === 'state')) {
      broadcast(client.room, client, message);
    }
  }
}

const server = http.createServer((req, res) => {
  const requested = req.url === '/' ? '/index.html' : decodeURIComponent(req.url.split('?')[0]);
  const file = path.resolve(root, `.${requested}`);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
server.on('upgrade', (req, socket) => {
  if (req.headers.upgrade !== 'websocket' || !req.headers['sec-websocket-key']) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.buffer = Buffer.alloc(0); socket.on('data', chunk => parseFrames(socket, chunk)); socket.on('close', () => remove(socket)); socket.on('error', () => remove(socket));
});
const basePort = Number(process.env.PORT) || 8765;
let currentPort = basePort;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && !process.env.PORT && currentPort < basePort + 10) {
    console.warn(`Port ${currentPort} is already in use, trying port ${currentPort + 1}...`);
    currentPort += 1;
    server.listen(currentPort, '0.0.0.0');
  } else {
    console.error(`Server error on port ${currentPort}:`, err.message);
    process.exit(1);
  }
});

server.on('listening', () => {
  console.log(`KAGE running at http://localhost:${currentPort}`);
});

server.listen(currentPort, '0.0.0.0');
