import { storage } from './storage'

const rand = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
let device = null

// Same idea as the website: one id per device, one per running copy of the app
export function deviceId() {
  if (!device) {
    device = storage.get('d2-device', null)
    if (!device) {
      device = rand()
      storage.set('d2-device', device)
    }
  }
  return device
}
export const instanceId = rand()
