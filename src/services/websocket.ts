import { Buffer } from 'buffer';
import { Platform } from 'react-native';
import { playAudioChunk, stopAudioPlayback, initAudioSystem, cleanupAudio } from './audioManager';

let ws: WebSocket | null = null;
let connectionCallback: ((status: string) => void) | null = null;
let frequencyCallback: ((status: string) => void) | null = null;
let isStreaming: boolean = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingInterval: ReturnType<typeof setInterval> | null = null;

const SERVER_URLS = ['ws://10.42.0.1:8080', 'ws://10.42.0.1:8080'];
const RECONNECT_DELAY = 3000;
const PING_INTERVAL = 15000;

let currentUrlIndex = 0;

export const conectarWebSocket = async (
  onConnectionChange: (status: string) => void,
  onFrequencyChange: (status: string) => void
): Promise<void> => {
  connectionCallback = onConnectionChange;
  frequencyCallback = onFrequencyChange;
  
  if (reconnectTimer) clearTimeout(reconnectTimer);
  
  try {
    ws = new WebSocket(SERVER_URLS[currentUrlIndex]);
    
    ws.onopen = () => {
      console.log(`✅ WebSocket conectado a ${SERVER_URLS[currentUrlIndex]}`);
      connectionCallback?.('CONECTADO');
      initAudio();
      startPingInterval();
    };
    
    ws.onmessage = (event: MessageEvent) => {
      const data = event.data;
      
      if (typeof data === 'string') {
        try {
          const message = JSON.parse(data);
          handleControlMessage(message);
        } catch (e) {
          console.error('Error parsing message:', e);
        }
      } else if (data instanceof Blob) {
        const reader = new FileReader();
        reader.onload = async () => {
          const base64 = (reader.result as string).split(',')[1] || reader.result;
          await playAudioChunk(base64 as string);
        };
        reader.readAsDataURL(data);
      } else if (data instanceof ArrayBuffer) {
        const base64 = Buffer.from(data).toString('base64');
        playAudioChunk(base64);
      }
    };
    
    ws.onerror = (error: Event) => {
      console.error('❌ WebSocket error:', error);
      connectionCallback?.('ERROR');
    };
    
    ws.onclose = () => {
      console.log('🔌 WebSocket desconectado');
      connectionCallback?.('DESCONECTADO');
      frequencyCallback?.('DISPONIBLE');
      stopMicrophone();
      stopPingInterval();
      scheduleReconnect();
    };
  } catch (error) {
    console.error('Error conectando a', SERVER_URLS[currentUrlIndex], error);
    currentUrlIndex = (currentUrlIndex + 1) % SERVER_URLS.length;
    return conectarWebSocket(connectionCallback!, frequencyCallback!);
  }
};

const scheduleReconnect = (): void => {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    console.log('🔄 Reconectando...');
    if (connectionCallback && frequencyCallback) {
      conectarWebSocket(connectionCallback, frequencyCallback);
    }
  }, RECONNECT_DELAY);
};

const startPingInterval = (): void => {
  stopPingInterval();
  pingInterval = setInterval(() => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'PING', timestamp: Date.now() }));
    }
  }, PING_INTERVAL);
};

const stopPingInterval = (): void => {
  if (pingInterval) {
    clearInterval(pingInterval);
    pingInterval = null;
  }
};

const handleControlMessage = (message: any): void => {
  switch (message.type) {
    case 'CHANNEL_BUSY':
      console.log('🔴 Canal ocupado');
      frequencyCallback?.('ESCUCHANDO');
      stopMicrophone();
      break;
      
    case 'CHANNEL_FREE':
      console.log('🟢 Canal libre');
      frequencyCallback?.('DISPONIBLE');
      break;
      
    case 'STREAM_REJECTED':
      console.log('⛔ Transmisión rechazada');
      frequencyCallback?.('ESCUCHANDO');
      break;
  }
};

const initAudio = async (): Promise<void> => {
  try {
    await initAudioSystem();
    console.log('🎤 Audio inicializado');
  } catch (error) {
    console.error('Error inicializando audio:', error);
  }
};

export const enviarComandoPTT = (comando: string): void => {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    console.warn('WebSocket no conectado');
    return;
  }
  
  if (comando === 'START_STREAM') {
    isStreaming = true;
  } else if (comando === 'STOP_STREAM') {
    isStreaming = false;
    stopMicrophone();
  }
  
  ws.send(JSON.stringify({ type: comando }));
};

const startMicrophone = (): void => {
  // Implementar con react-native-voice-stream
  console.log('🎙️ Micrófono activado');
};

const stopMicrophone = (): void => {
  console.log('🔇 Micrófono desactivado');
};

export const desconectarWebSocket = async (): Promise<void> => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  
  stopPingInterval();
  
  if (ws) {
    ws.close();
    ws = null;
  }
  
  stopAudioPlayback();
  await cleanupAudio();
  connectionCallback = null;
  frequencyCallback = null;
  
  console.log('👋 Recursos liberados');
};