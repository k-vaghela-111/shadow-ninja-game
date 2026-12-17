/* Room-based WebSocket relay client. The room host simulates the game and
 * broadcasts snapshots; the guest only sends Player 2 input. */
(function (global) {
  'use strict';

  let socket = null;
  let role = null;
  let latestRemoteInput = {};
  let handlers = {};

  function join(options) {
    leave();
    handlers = options;
    latestRemoteInput = {};
    const url = options.url.replace(/\/$/, '');
    socket = new WebSocket(url);
    socket.addEventListener('open', () => send({ type: 'join', room: options.room, intent: options.intent || 'join' }));
    socket.addEventListener('message', event => {
      let message;
      try { message = JSON.parse(event.data); } catch (_) { return; }
      if (message.type === 'role') {
        role = message.role;
        handlers.onReady && handlers.onReady(role);
      } else if (message.type === 'input' && role === 'host') {
        latestRemoteInput = message.input || {};
      } else if (message.type === 'state' && role === 'guest') {
        handlers.onState && handlers.onState(message.state);
      } else if (message.type === 'status') {
        handlers.onStatus && handlers.onStatus(message.text);
      }
    });
    socket.addEventListener('error', () => handlers.onStatus && handlers.onStatus('Could not connect to the WebSocket server.'));
    socket.addEventListener('close', () => {
      if (socket) handlers.onStatus && handlers.onStatus('Online room disconnected.');
    });
  }

  function send(message) {
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  function sendInput(input) { send({ type: 'input', input }); }
  function sendState(state) { send({ type: 'state', state }); }
  function getRemoteInput() { return latestRemoteInput; }
  function getRole() { return role; }
  function leave() {
    if (socket) { const old = socket; socket = null; old.close(); }
    role = null;
    latestRemoteInput = {};
  }

  global.ShadowNetwork = { join, leave, sendInput, sendState, getRemoteInput, getRole };
})(window);
