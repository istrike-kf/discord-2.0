// Some WebRTC versions (Chrome x native Android engine) re-number the RTP header
// extensions when they renegotiate, and the other side then refuses the offer with
// "RTP extension ID reassignment not supported". This keeps the IDs that were
// already agreed on, so a call never breaks because of it.

const EXTMAP = /^a=extmap:(\d+)(\/\w+)? (\S+)(.*)$/

function agreedIds(...descs) {
  const ids = new Map() // uri -> id
  for (const d of descs) {
    for (const line of d?.sdp?.split(/\r?\n/) || []) {
      const m = EXTMAP.exec(line)
      if (m && !ids.has(m[3])) ids.set(m[3], Number(m[1]))
    }
  }
  return ids
}

export function keepExtmapIds(sdp, agreed) {
  if (!sdp || !agreed.size) return sdp
  const lines = sdp.split(/\r?\n/)
  const taken = new Set(agreed.values())
  const chosen = new Map(agreed) // uri -> id in the result
  // ids the new sdp wants for extensions we never agreed on
  for (const line of lines) {
    const m = EXTMAP.exec(line)
    if (!m || chosen.has(m[3])) continue
    const want = Number(m[1])
    if (!taken.has(want)) {
      chosen.set(m[3], want)
      taken.add(want)
    }
  }
  for (const line of lines) {
    const m = EXTMAP.exec(line)
    if (!m || chosen.has(m[3])) continue
    let free = 1
    while (taken.has(free) && free <= 14) free++
    if (free > 14) {
      // two-byte range: 15 is reserved
      free = 16
      while (taken.has(free) && free <= 255) free++
    }
    if (free > 255) chosen.set(m[3], null)
    else {
      chosen.set(m[3], free)
      taken.add(free)
    }
  }
  const out = []
  for (const line of lines) {
    const m = EXTMAP.exec(line)
    if (!m) {
      out.push(line)
      continue
    }
    const id = chosen.get(m[3])
    if (id == null) continue
    out.push(`a=extmap:${id}${m[2] || ''} ${m[3]}${m[4]}`)
  }
  return out.join('\r\n')
}

/** RTCPeerConnection that keeps the agreed RTP extension IDs on renegotiation. */
export function safePeerConnection(Base) {
  return class SafePeerConnection extends Base {
    setRemoteDescription(desc) {
      if (!desc || !desc.sdp || (desc.type !== 'offer' && desc.type !== 'answer')) return super.setRemoteDescription(desc)
      const local = this.currentLocalDescription !== undefined ? this.currentLocalDescription : this.localDescription
      const remote = this.currentRemoteDescription !== undefined ? this.currentRemoteDescription : this.remoteDescription
      const agreed = agreedIds(remote, local)
      const sdp = keepExtmapIds(desc.sdp, agreed)
      return super.setRemoteDescription(sdp === desc.sdp ? desc : { type: desc.type, sdp })
    }
  }
}
