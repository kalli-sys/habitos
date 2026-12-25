import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync, type ImagePickerAsset } from 'expo-image-picker';

/** Abre el selector del sistema: la app solo recibe las fotos que la persona elige y no pide acceso a la fototeca. */
export async function pick(limit: number): Promise<ImagePickerAsset[]> {
  const r = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: limit > 1, selectionLimit: limit, exif: false });
  return r.canceled ? [] : r.assets;
}
/** Pide la cámara solo en este momento. null si la persona no dio permiso. */
export async function shoot(): Promise<ImagePickerAsset[] | null> {
  if (!(await requestCameraPermissionsAsync()).granted) return null;
  const r = await launchCameraAsync({ mediaTypes: ['images'], exif: false });
  return r.canceled ? [] : r.assets;
}
/** Copia reducida en JPEG, sin la ubicación ni los demás datos ocultos del original. */
export async function shrink(a: ImagePickerAsset) {
  const c = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > 1400) c.resize(a.width >= a.height ? { width: 1400 } : { height: 1400 });
  return (await c.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.84 });
}
