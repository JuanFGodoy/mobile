import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  AppState,
  AppStateStatus
} from 'react-native';
import { conectarWebSocket, desconectarWebSocket, enviarComandoPTT } from './src/services/websocket';
import { requestAllPermissions } from './src/utils/permissions';

type EstadoConexion = 'CONECTADO' | 'DESCONECTADO' | 'ERROR';
type EstadoFrecuencia = 'DISPONIBLE' | 'HABLANDO' | 'ESCUCHANDO';

export default function App(): React.JSX.Element {
  const [estadoConexion, setEstadoConexion] = useState<EstadoConexion>('DESCONECTADO');
  const [estadoFrecuencia, setEstadoFrecuencia] = useState<EstadoFrecuencia>('DISPONIBLE');
  const appState = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    initializeApp();

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      desconectarWebSocket();
      subscription.remove();
    };
  }, []);

  const initializeApp = async (): Promise<void> => {
    const hasPermissions = await requestAllPermissions();
    if (!hasPermissions) {
      Alert.alert(
        'Permisos Requeridos',
        'La aplicación necesita acceso al micrófono para funcionar como walkie-talkie.',
        [{ text: 'OK' }]
      );
      return;
    }

    conectarWebSocket(
      (status: string) => setEstadoConexion(status as EstadoConexion),
      (frecuenciaStatus: string) => setEstadoFrecuencia(frecuenciaStatus as EstadoFrecuencia)
    );
  };

  const handleAppStateChange = (nextAppState: AppStateStatus): void => {
    if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
      console.log('App activada, reconectando...');
      conectarWebSocket(
        (status: string) => setEstadoConexion(status as EstadoConexion),
        (frecuenciaStatus: string) => setEstadoFrecuencia(frecuenciaStatus as EstadoFrecuencia)
      );
    } else if (nextAppState === 'background') {
      if (estadoFrecuencia === 'HABLANDO') {
        enviarComandoPTT('STOP_STREAM');
        setEstadoFrecuencia('DISPONIBLE');
      }
    }
    appState.current = nextAppState;
  };

  const alPresionarBoton = (): void => {
    if (estadoFrecuencia === 'DISPONIBLE' && estadoConexion === 'CONECTADO') {
      setEstadoFrecuencia('HABLANDO');
      enviarComandoPTT('START_STREAM');
    }
  };

  const alSoltarBoton = (): void => {
    if (estadoFrecuencia === 'HABLANDO') {
      setEstadoFrecuencia('DISPONIBLE');
      enviarComandoPTT('STOP_STREAM');
    }
  };

  const obtenerEstiloBoton = (): any => {
    if (estadoConexion !== 'CONECTADO') return styles.botonDesactivado;
    if (estadoFrecuencia === 'HABLANDO') return styles.botonHablando;
    if (estadoFrecuencia === 'ESCUCHANDO') return styles.botonOcupado;
    return styles.botonDisponible;
  };

  const obtenerTextoBoton = (): string => {
    if (estadoConexion !== 'CONECTADO') return 'SIN CONEXIÓN';
    if (estadoFrecuencia === 'HABLANDO') return 'TRANSMITIENDO...';
    if (estadoFrecuencia === 'ESCUCHANDO') return 'FRECUENCIA OCUPADA';
    return 'PRESIONAR PARA HABLAR';
  };

  return (
    <SafeAreaView style={styles.contenedorPrincipal}>
      <StatusBar barStyle="light-content" backgroundColor="#1A1A1A" />
      
      <View style={styles.pantallaDigital}>
        <Text style={styles.tituloRadio}>WALKIE-TALKIE</Text>
        <Text style={styles.subtituloRadio}>RED PRIVADA LOCAL</Text>
        
        <View style={styles.filaInfo}>
          <Text style={[styles.badge, estadoConexion === 'CONECTADO' ? styles.badgeVerde : styles.badgeRojo]}>
            ● {estadoConexion}
          </Text>
          <Text style={styles.textoCanal}>CH-01</Text>
        </View>

        <View style={styles.contenedorEstadoFrecuencia}>
          <Text style={styles.etiquetaEstado}>ESTADO:</Text>
          <Text style={[
            styles.valorEstado,
            estadoFrecuencia === 'HABLANDO' && styles.estadoHablando,
            estadoFrecuencia === 'ESCUCHANDO' && styles.estadoEscuchando
          ]}>
            {estadoFrecuencia}
          </Text>
        </View>
      </View>

      <View style={styles.cuerpoRadio}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPressIn={alPresionarBoton}
          onPressOut={alSoltarBoton}
          disabled={estadoConexion !== 'CONECTADO' || estadoFrecuencia === 'ESCUCHANDO'}
          style={[styles.botonPTTBase, obtenerEstiloBoton()]}
        >
          <View style={styles.anilloInternoBoton}>
            <Text style={styles.textoBotonPTT}>{obtenerTextoBoton()}</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={styles.textoFooter}>🔒 RED PRIVADA • PULSAR PARA HABLAR</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedorPrincipal: { flex: 1, backgroundColor: '#1A1A1A' },
  pantallaDigital: { backgroundColor: '#2C3E50', margin: 20, padding: 15, borderRadius: 8, borderWidth: 2, borderColor: '#34495E' },
  tituloRadio: { color: '#ECF0F1', fontSize: 20, fontWeight: 'bold', textAlign: 'center', letterSpacing: 2 },
  subtituloRadio: { color: '#BDC3C7', fontSize: 12, textAlign: 'center', marginBottom: 10 },
  filaInfo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 },
  badge: { fontSize: 12, fontWeight: 'bold', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  badgeVerde: { backgroundColor: '#2ECC71', color: '#FFF' },
  badgeRojo: { backgroundColor: '#E74C3C', color: '#FFF' },
  textoCanal: { color: '#F1C40F', fontSize: 20, fontWeight: 'bold', fontFamily: 'monospace' },
  contenedorEstadoFrecuencia: { flexDirection: 'row', marginTop: 15, borderTopWidth: 1, borderTopColor: '#34495E', paddingTop: 10, justifyContent: 'center' },
  etiquetaEstado: { color: '#BDC3C7', marginRight: 5, fontWeight: 'bold' },
  valorEstado: { color: '#2ECC71', fontWeight: 'bold' },
  estadoHablando: { color: '#E74C3C' },
  estadoEscuchando: { color: '#F1C40F' },
  cuerpoRadio: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  botonPTTBase: { width: 250, height: 250, borderRadius: 125, justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5 },
  botonDisponible: { backgroundColor: '#34495E', borderColor: '#2C3E50', borderWidth: 6 },
  botonHablando: { backgroundColor: '#E74C3C', borderColor: '#C0392B', borderWidth: 6 },
  botonOcupado: { backgroundColor: '#7F8C8D', borderColor: '#95A5A6', borderWidth: 6 },
  botonDesactivado: { backgroundColor: '#2C3E50', opacity: 0.3 },
  anilloInternoBoton: { width: 210, height: 210, borderRadius: 105, borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  textoBotonPTT: { color: '#FFF', fontWeight: 'bold', fontSize: 16, textAlign: 'center', letterSpacing: 1 },
  footer: { padding: 15, alignItems: 'center' },
  textoFooter: { color: '#555', fontSize: 12, fontWeight: 'bold' },
});