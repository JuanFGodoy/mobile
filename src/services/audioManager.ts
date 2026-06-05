import Sound from 'react-native-sound';

// Permitir audio en segundo plano
Sound.setCategory('Playback');

let audioQueue: string[] = [];
let isPlaying: boolean = false;
let currentSound: Sound | null = null;

export const initAudioSystem = async (): Promise<boolean> => {
  console.log('✅ Sistema de audio inicializado');
  return true;
};

export const playAudioChunk = async (base64Audio: string): Promise<void> => {
  try {
    audioQueue.push(base64Audio);
    if (!isPlaying) {
      playNextInQueue();
    }
  } catch (error) {
    console.error('Error encolando audio:', error);
  }
};

const playNextInQueue = (): void => {
  if (audioQueue.length === 0) {
    isPlaying = false;
    return;
  }
  
  isPlaying = true;
  const audioData = audioQueue.shift()!;
  
  // Crear archivo de audio temporal desde base64
  const tempFile = `${Date.now()}.wav`;
  
  const sound = new Sound(audioData, (error) => {
    if (error) {
      console.error('Error reproduciendo:', error);
      playNextInQueue();
    } else {
      sound.play(() => {
        sound.release();
        playNextInQueue();
      });
    }
  });
};

export const stopAudioPlayback = (): void => {
  audioQueue = [];
  isPlaying = false;
  if (currentSound) {
    currentSound.stop();
    currentSound.release();
    currentSound = null;
  }
};

export const cleanupAudio = (): void => {
  stopAudioPlayback();
  console.log('🧹 Recursos limpiados');
};