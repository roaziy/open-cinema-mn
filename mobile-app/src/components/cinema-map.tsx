import { requireOptionalNativeModule } from 'expo';
import { Image } from 'expo-image';
import type { AppleMaps as AppleMapsNs } from 'expo-maps';
import { Film } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { fonts } from '@/theme/type';
import { Pressable } from './pressable';

const TILE = 256;
/** Esri's dark canvas goes no closer than street level (16). */
const ZOOM = 16;
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas';
/** The dark streets, then their names over them. */
const LAYERS = ['World_Dark_Gray_Base', 'World_Dark_Gray_Reference'] as const;

/**
 * Apple's own map (expo-maps), only in a build that has it: an app installed before it was
 * added falls back to the still map below instead of failing on a missing native view.
 */
const AppleMapView: ComponentType<AppleMapsNs.MapProps> | null =
  Platform.OS === 'ios' && requireOptionalNativeModule('ExpoAppleMaps')
    ? // Loaded only when the native view exists, so no static import.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('expo-maps').AppleMaps.View
    : null;

/** Web Mercator: the world pixel of a point at a zoom level (256 px tiles). */
function worldPixel(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const size = TILE * 2 ** zoom;
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size,
  };
}

/**
 * The cinema on a map: Apple Maps in its dark style with the cinema pinned, held still under a
 * tap that hands over to the maps app. Without Apple's map (Android, an older build), a still
 * picture of the street from Esri's dark canvas tiles with the same pin.
 */
export function CinemaMap(props: {
  lat: number;
  lng: number;
  name: string;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const { lat, lng, name, width, height, onPress } = props;
  if (!AppleMapView) return <StillMap {...props} />;
  return (
    <View style={[styles.box, { width, height }]}>
      <AppleMapView
        style={StyleSheet.absoluteFill}
        cameraPosition={{ coordinates: { latitude: lat, longitude: lng }, zoom: 15.5 }}
        colorScheme={'DARK' as AppleMapsNs.MapColorScheme}
        markers={[
          {
            id: 'cinema',
            coordinates: { latitude: lat, longitude: lng },
            title: name,
            systemImage: 'film',
            tintColor: colors.action,
          },
        ]}
        properties={{ pointsOfInterest: { including: [] } }}
        uiSettings={{
          compassEnabled: false,
          myLocationButtonEnabled: false,
          scaleBarEnabled: false,
        }}
      />
      {/* The map does not move: the whole of it is one tap into the maps app. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onPress}
        accessibilityRole="link"
        accessibilityLabel={name}
      />
    </View>
  );
}

/** Esri's dark canvas tiles laid edge to edge around the cinema, its pin in the middle. */
function StillMap({
  lat,
  lng,
  name,
  width,
  height,
  onPress,
}: {
  lat: number;
  lng: number;
  name: string;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const c = worldPixel(lat, lng, ZOOM);
  const left = c.x - width / 2;
  const top = c.y - height / 2;
  const tiles: { x: number; y: number }[] = [];
  for (let x = Math.floor(left / TILE); x <= Math.floor((left + width) / TILE); x++) {
    for (let y = Math.floor(top / TILE); y <= Math.floor((top + height) / TILE); y++) {
      tiles.push({ x, y });
    }
  }
  return (
    <Pressable
      style={[styles.box, { width, height }]}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={name}
    >
      {tiles.flatMap(({ x, y }) =>
        LAYERS.map((layer) => (
          <Image
            key={`${layer}-${x}-${y}`}
            source={`${ESRI}/${layer}/MapServer/tile/${ZOOM}/${y}/${x}`}
            style={[styles.tile, { left: x * TILE - left, top: y * TILE - top }]}
            transition={150}
          />
        )),
      )}
      <View
        style={[styles.pin, { left: width / 2 - 20, top: height / 2 - 46 }]}
        pointerEvents="none"
      >
        <View style={styles.pinHead}>
          <Film size={18} color={colors.onAction} strokeWidth={2} />
        </View>
        <View style={styles.pinTip} />
      </View>
      <Text style={[styles.label, { top: height / 2 + 4 }]} numberOfLines={1} pointerEvents="none">
        {name}
      </Text>
      <Text style={styles.credit} pointerEvents="none">
        Esri, HERE, Garmin, © OpenStreetMap
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    borderCurve: 'continuous',
  },
  tile: { position: 'absolute', width: TILE, height: TILE },
  pin: { position: 'absolute', width: 40, alignItems: 'center' },
  pinHead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinTip: {
    width: 0,
    height: 0,
    marginTop: -2,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF',
  },
  label: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.ink,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowRadius: 4,
  },
  credit: {
    position: 'absolute',
    left: 10,
    bottom: 6,
    fontSize: 9,
    color: 'rgba(255,255,255,0.55)',
  },
});
