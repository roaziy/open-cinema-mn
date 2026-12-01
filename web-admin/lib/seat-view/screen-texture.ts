import type * as THREE from 'three';
import type { ScreenSource } from './camera-math';

/** The admin preview draws the screen as a flat tone: no image is loaded. */
export function useScreenTexture(
  _source: ScreenSource,
  _planeAspect: number,
  _maxTextureSize: number,
): THREE.Texture | null {
  return null;
}
