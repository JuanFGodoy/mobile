import { PermissionsAndroid, Platform, Permission } from 'react-native';

/**
 * Solicita permisos necesarios para la aplicación
 */
export const requestAllPermissions = async (): Promise<boolean> => {
  if (Platform.OS === 'android') {
    try {
      const permissions: any[] = [
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        'android.permission.INTERNET' as const,
        'android.permission.ACCESS_NETWORK_STATE' as const, // Usar string literal
      ];
      
      // Android 12+ necesita permisos de Bluetooth para manos libres
      if (Platform.Version >= 31) {
        permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
        permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN);
      } else {
        permissions.push('android.permission.BLUETOOTH' as Permission);
        permissions.push('android.permission.BLUETOOTH_ADMIN' as Permission);
      }
      
      const granted = await PermissionsAndroid.requestMultiple(permissions);
      
      const allGranted = Object.values(granted).every(
        (status) => status === PermissionsAndroid.RESULTS.GRANTED
      );
      
      if (!allGranted) {
        console.warn('Algunos permisos fueron denegados');
      }
      
      return allGranted;
    } catch (err) {
      console.warn('Error solicitando permisos:', err);
      return false;
    }
  }
  
  // iOS maneja permisos automáticamente con las entradas en Info.plist
  return true;
};