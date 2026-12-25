import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { panelDetail } from '../../src/coachwork.js'
import { setTrack, frame } from '../../src/race.js'

setTrack('spa')
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const files = read('scripts/visual/scenes.json').map(({ id }) => 'woodland/' + id)
const audit = {}
for (const name of [...files, 'hd/close', 'hd/cockpit', 'hd-joints/close']) {
  const { meta } = read('evidence/' + name + '.json')
  const eye = new Vector3().fromArray(meta.eye)
  const distance = eye.distanceTo(frame(meta.s).at(meta.x, 0.008))
  const width = (0.0062 * meta.buffer[1]) / (2 * Math.max(distance, 1) * Math.tan((meta.fov * Math.PI) / 360))
  audit[name] = {
    projectedGapPx: width,
    activeFromBase: meta.camera !== 3 && panelDetail(width, false),
    activeFromGroove: meta.camera !== 3 && panelDetail(width, true),
  }
}
console.log(JSON.stringify(audit, null, 2))
