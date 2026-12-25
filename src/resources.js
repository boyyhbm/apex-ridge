import * as T from 'three'
import { vehicleAssets } from './car.js'
const load = new T.TextureLoader()
export const assets = {}
export async function preload() {
  await Promise.all([
    vehicleAssets(),
    Promise.all(
      [
        'aerial_asphalt_01_Diffuse.jpg',
        'aerial_asphalt_01_Rough.jpg',
        'concrete_wall_008_Diffuse.jpg',
        'concrete_wall_008_nor_gl.jpg',
        'fabric_leather_01_Diffuse.jpg',
        'fabric_leather_01_Rough.jpg',
        'fabric_leather_01_nor_gl.jpg',
        'scuba_suede_Rough.jpg',
        'tree.png',
        'canopy.png',
        'sapling.png',
        'ardennes.webp',
        'ardennes_nor_gl.webp',
        'ardennes-lod.webp',
        'aerial_grass_rockDiffuse.webp',
        'asphalt_pit_laneDiffuse.webp',
        'plastered_wall_04Diffuse.webp',
        'mesh.webp',
        'daylight.jpg',
        'sunset.jpg',
        'pitlane.jpg',
        'pitlane_nor_gl.jpg',
        'hills.jpg',
        'scuba_suedeDiffuse.jpg',
        'scuba_suedenor_gl.jpg',
        'leather_whitenor_gl.jpg',
        'alps.png',
        'grass_groundnor_gl.jpg',
        'gravel_ground_01nor_gl.jpg',
        'asphalt_trackRough.jpg',
        'painted_concretenor_gl.jpg',
        'asphalt_trackDiffuse.jpg',
        'asphalt_track_disp_2k.jpg',
        'asphalt_tracknor_gl.jpg',
        'grass_groundDiffuse.jpg',
        'gravel_ground_01Diffuse.jpg',
        'rock_face_04Diffuse.jpg',
        'rock_face_04nor_gl.jpg',
        'asphalt_02Diffuse.jpg',
      ].map(async (file) => {
        const t = await load.loadAsync(
          window.apexAssets?.[file] || 'assets/' + file + (file.startsWith('asphalt_track') ? '?v=6' : ''),
        )
        t.colorSpace =
          file.includes('_disp_') || file.includes('Rough') || file.includes('nor_gl')
            ? T.NoColorSpace
            : T.SRGBColorSpace
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.anisotropy = file.includes('asphalt')
          ? 16
          : file.includes('_Rough') || file.includes('nor_gl')
            ? 8
            : 4
        assets[file.split('.')[0]] = t
      }),
    ),
  ])
}
// Full-resolution scans are optional. Keep the smaller originals available for
// quality changes, and use them immediately while the 4K set is in flight.
let pending,
  filmRequested = false
const maps = []
function applyScans() {
  for (const [texture, standard, hi] of maps) {
    const image = filmRequested ? hi : standard
    if (image !== texture.image) {
      texture.dispose()
      texture.image = image
      texture.needsUpdate = true
    }
  }
}
export function filmScans(enabled) {
  filmRequested = enabled
  if (enabled) {
    pending ??= Promise.all(
      ['asphalt_track_Diffuse', 'asphalt_track_Rough', 'asphalt_track_nor_gl', 'grass_ground_Diffuse'].map(
        async (name) => {
          const file = name + '_4k.webp'
          const original = assets[name.replace(/_([^_]+|nor_gl)$/, '$1')]
          try {
            const hd = await new T.ImageLoader().loadAsync(window.apexAssets?.[file] || 'assets/' + file)
            maps.push([original, original.image, hd])
            applyScans()
          } catch {
            /* The standard map remains usable offline or on a slow connection. */
          }
        },
      ),
    )
  }
  applyScans()
  return pending
}
