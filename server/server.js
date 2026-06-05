const WebSocket = require('ws');

// Configuración
const PORT = 8080;
const server = new WebSocket.Server({ port: PORT });

// Estado global del sistema
let activeSpeaker = null;           // ID del cliente que está transmitiendo
const clients = new Map();          // Almacena { ws: { id, isStreaming } }

// Estadísticas (opcional)
let totalMessages = 0;
let totalAudioBytes = 0;

console.log(`🎙️ Servidor Walkie-Talkie iniciado en puerto ${PORT}`);
console.log(`📡 Esperando conexiones en ws://0.0.0.0:${PORT}`);

server.on('connection', (ws, req) => {
  const clientId = `${req.socket.remoteAddress}:${req.socket.remotePort}`;
  clients.set(ws, { 
    id: clientId, 
    isStreaming: false,
    connectedAt: new Date()
  });
  
  console.log(`🔌 Cliente conectado: ${clientId} | Total: ${clients.size}`);

  // Enviar estado actual del canal al nuevo cliente
  const channelStatus = activeSpeaker ? 'BUSY' : 'FREE';
  ws.send(JSON.stringify({
    type: 'CHANNEL_STATUS',
    status: channelStatus,
    occupiedBy: activeSpeaker
  }));

  ws.on('message', (data) => {
    totalMessages++;
    
    // Intentar parsear como JSON (mensajes de control)
    try {
      const message = JSON.parse(data);
      handleControlMessage(ws, clientId, message);
    } catch (e) {
      // No es JSON -> es audio en crudo
      handleAudioMessage(ws, clientId, data);
    }
  });

  ws.on('close', () => {
    handleClientDisconnect(ws, clientId);
  });

  ws.on('error', (error) => {
    console.error(`❌ Error en cliente ${clientId}:`, error.message);
    handleClientDisconnect(ws, clientId);
  });
});

/**
 * Maneja mensajes de control (START_STREAM, STOP_STREAM)
 */
function handleControlMessage(ws, clientId, message) {
  switch (message.type) {
    case 'START_STREAM':
      if (!activeSpeaker) {
        // Canal libre: permitir transmisión
        activeSpeaker = clientId;
        const client = clients.get(ws);
        if (client) client.isStreaming = true;
        
        console.log(`🔴 ${clientId} comenzó a transmitir`);
        
        // Notificar a todos que el canal está ocupado
        broadcastToAll({
          type: 'CHANNEL_BUSY',
          occupiedBy: clientId,
          timestamp: Date.now()
        });
      } else {
        // Canal ocupado: rechazar transmisión
        console.log(`⛔ ${clientId} intentó transmitir pero canal ocupado por ${activeSpeaker}`);
        ws.send(JSON.stringify({
          type: 'STREAM_REJECTED',
          reason: 'Canal ocupado por otro usuario',
          occupiedBy: activeSpeaker
        }));
      }
      break;
      
    case 'STOP_STREAM':
      if (activeSpeaker === clientId) {
        activeSpeaker = null;
        const client = clients.get(ws);
        if (client) client.isStreaming = false;
        
        console.log(`⏹️ ${clientId} dejó de transmitir`);
        
        // Notificar a todos que el canal está libre
        broadcastToAll({
          type: 'CHANNEL_FREE',
          timestamp: Date.now()
        });
      }
      break;
      
    case 'PING':
      // Responder al ping para mantener conexión
      ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
      break;
  }
}

/**
 * Maneja mensajes de audio (retransmisión a todos los demás clientes)
 */
function handleAudioMessage(ws, clientId, audioData) {
  // Solo retransmitir si el remitente es el speaker activo
  if (activeSpeaker === clientId) {
    totalAudioBytes += audioData.length;
    
    // Retransmitir audio a todos los demás clientes
    clients.forEach((_, client) => {
      if (client !== ws && client.readyState === WebSocket.OPEN) {
        client.send(audioData);
      }
    });
  }
}

/**
 * Maneja la desconexión de un cliente
 */
function handleClientDisconnect(ws, clientId) {
  // Si el que se desconecta era el speaker activo, liberar canal
  if (activeSpeaker === clientId) {
    activeSpeaker = null;
    broadcastToAll({
      type: 'CHANNEL_FREE',
      reason: 'speaker_disconnected',
      timestamp: Date.now()
    });
    console.log(`⚠️ Speaker activo desconectado: ${clientId}`);
  }
  
  clients.delete(ws);
  console.log(`🔌 Cliente desconectado: ${clientId} | Restantes: ${clients.size}`);
}

/**
 * Envía un mensaje JSON a todos los clientes conectados
 */
function broadcastToAll(message) {
  const messageStr = JSON.stringify(message);
  clients.forEach((_, client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(messageStr);
    }
  });
}

// Mostrar estadísticas cada 30 segundos
setInterval(() => {
  if (totalMessages > 0 || totalAudioBytes > 0) {
    console.log(`📊 Estadísticas: ${clients.size} clientes | ${totalMessages} mensajes | ${(totalAudioBytes / 1024 / 1024).toFixed(2)} MB audio`);
    totalMessages = 0;
    totalAudioBytes = 0;
  }
}, 30000);