import type * as THREE from 'three';

/** The admin preview keeps the carpet's flat colour: no texture file is loaded. */
export function useCarpetTexture(_enabled: boolean): THREE.Texture | null {
  return null;
}
