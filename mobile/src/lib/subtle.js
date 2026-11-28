// WebCrypto (crypto.subtle) subset implemented in pure JS, for runtimes that lack it
// (React Native / Hermes). Covers exactly what Trystero uses:
// SHA-256, PBKDF2, HKDF, HMAC-SHA256, AES-GCM, ECDSA P-256 (SHA-256), ECDH P-256.
// PBKDF2 can be delegated to a fast native implementation via setPbkdf2().
import { p256 } from '@noble/curves/nist.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { hmac } from '@noble/hashes/hmac.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js'
import { gcm } from '@noble/ciphers/aes.js'

let pbkdf2Impl = (password, salt, iterations, bytes) => pbkdf2Async(sha256, password, salt, { c: iterations, dkLen: bytes })

/** fn(password: Uint8Array, salt: Uint8Array, iterations: number, bytes: number) => Promise<Uint8Array> */
export function setPbkdf2(fn) {
  pbkdf2Impl = fn
}

// Optional native P-256 (much faster than pure JS on phones):
// { generate() => {d, pub}, sign(d, msg) => sig64, verify(pub, sig64, msg) => bool, ecdh(d, pub) => x32 }
let native = null
export function setNativeP256(impl) {
  native = impl
}

const SHIM = Symbol('d2-subtle-key')

const u8 = (d) => {
  if (d instanceof Uint8Array) return d
  if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength)
  if (d instanceof ArrayBuffer) return new Uint8Array(d)
  throw new TypeError('Expected BufferSource')
}
const out = (bytes) => {
  const b = new Uint8Array(bytes.length)
  b.set(bytes)
  return b.buffer
}
const algName = (a) => (typeof a === 'string' ? a : a?.name || '').toUpperCase()
const hashName = (h) => (typeof h === 'string' ? h : h?.name || '').toUpperCase()

const b64u = {
  enc(bytes) {
    let s = ''
    for (const x of bytes) s += String.fromCharCode(x)
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  },
  dec(str) {
    const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4))
    const b = new Uint8Array(s.length)
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
    return b
  },
}

class ShimKey {
  constructor(type, algorithm, extractable, usages, material) {
    this.type = type
    this.algorithm = algorithm
    this.extractable = extractable
    this.usages = usages
    this[SHIM] = material // { raw } | { d, pub }
  }
}

const notSupported = (what) => {
  const e = new Error(`subtle shim: unsupported ${what}`)
  e.name = 'NotSupportedError'
  return e
}

function ecAlgo(a) {
  const name = algName(a)
  if ((name === 'ECDSA' || name === 'ECDH') && (a.namedCurve || 'P-256') === 'P-256') return { name, namedCurve: 'P-256' }
  throw notSupported(`EC algorithm ${name}/${a?.namedCurve}`)
}

function checkPublic(pub) {
  p256.Point.fromBytes(pub).assertValidity()
  return pub
}

export const subtle = {
  async digest(algorithm, data) {
    if (hashName(algorithm) !== 'SHA-256') throw notSupported(`digest ${hashName(algorithm)}`)
    return out(sha256(u8(data)))
  },

  async importKey(format, keyData, algorithm, extractable, usages) {
    const name = algName(algorithm)
    if (format === 'raw') {
      const raw = u8(keyData).slice()
      if (name === 'PBKDF2' || name === 'HKDF') return new ShimKey('secret', { name }, false, usages, { raw })
      if (name === 'AES-GCM') {
        if (![16, 24, 32].includes(raw.length)) throw new Error('bad AES key length')
        return new ShimKey('secret', { name, length: raw.length * 8 }, extractable, usages, { raw })
      }
      if (name === 'HMAC') return new ShimKey('secret', { name, hash: { name: 'SHA-256' }, length: raw.length * 8 }, extractable, usages, { raw })
      if (name === 'ECDSA' || name === 'ECDH') {
        const pub = checkPublic(raw.length === 65 ? raw : p256.Point.fromBytes(raw).toBytes(false))
        return new ShimKey('public', ecAlgo(algorithm), true, usages, { pub })
      }
    }
    if (format === 'jwk' && (name === 'ECDSA' || name === 'ECDH')) {
      const j = keyData
      if (j.kty !== 'EC' || j.crv !== 'P-256') throw notSupported('jwk curve')
      const x = b64u.dec(j.x)
      const y = b64u.dec(j.y)
      const pub = new Uint8Array(65)
      pub[0] = 4
      pub.set(x, 1)
      pub.set(y, 33)
      checkPublic(pub)
      if (j.d) {
        const d = b64u.dec(j.d)
        if (!native) {
          const derived = p256.getPublicKey(d, false)
          if (derived.some((v, i) => v !== pub[i])) throw new Error('jwk d does not match x/y')
        }
        return new ShimKey('private', ecAlgo(algorithm), extractable, usages, { d, pub })
      }
      return new ShimKey('public', ecAlgo(algorithm), true, usages, { pub })
    }
    throw notSupported(`importKey ${format}/${name}`)
  },

  async exportKey(format, key) {
    const m = key[SHIM]
    if (!m) throw new TypeError('not a shim key')
    if (key.type === 'private' && !key.extractable) throw new Error('key is not extractable')
    if (format === 'raw') {
      if (m.raw) return out(m.raw)
      if (key.type === 'public') return out(m.pub)
    }
    if (format === 'jwk' && m.pub) {
      const jwk = { kty: 'EC', crv: 'P-256', x: b64u.enc(m.pub.subarray(1, 33)), y: b64u.enc(m.pub.subarray(33, 65)), ext: true, key_ops: key.usages }
      if (key.type === 'private') jwk.d = b64u.enc(m.d)
      return jwk
    }
    throw notSupported(`exportKey ${format}`)
  },

  async generateKey(algorithm, extractable, usages) {
    const algo = ecAlgo(algorithm)
    let d, pub
    if (native) ({ d, pub } = await native.generate())
    else {
      d = p256.utils.randomSecretKey()
      pub = p256.getPublicKey(d, false)
    }
    const pubUsages = usages.filter((u) => u === 'verify')
    const privUsages = usages.filter((u) => u !== 'verify')
    return {
      privateKey: new ShimKey('private', algo, extractable, privUsages, { d, pub }),
      publicKey: new ShimKey('public', algo, true, pubUsages, { pub }),
    }
  },

  async sign(algorithm, key, data) {
    const name = algName(algorithm)
    if (name === 'ECDSA') {
      if (hashName(algorithm.hash) !== 'SHA-256') throw notSupported('ECDSA hash')
      // WebCrypto returns IEEE P1363 (r||s, 64 bytes)
      if (native) return out(await native.sign(key[SHIM].d, u8(data)))
      return out(p256.sign(u8(data), key[SHIM].d, { prehash: true, format: 'compact' }))
    }
    if (name === 'HMAC') return out(hmac(sha256, key[SHIM].raw, u8(data)))
    throw notSupported(`sign ${name}`)
  },

  async verify(algorithm, key, signature, data) {
    const name = algName(algorithm)
    if (name === 'ECDSA') {
      try {
        if (native) return await native.verify(key[SHIM].pub, u8(signature), u8(data))
        // Browsers emit high-S signatures too, so accept both
        return p256.verify(u8(signature), u8(data), key[SHIM].pub, { prehash: true, lowS: false, format: 'compact' })
      } catch {
        return false
      }
    }
    if (name === 'HMAC') {
      const mac = hmac(sha256, key[SHIM].raw, u8(data))
      const sig = u8(signature)
      if (sig.length !== mac.length) return false
      let diff = 0
      for (let i = 0; i < mac.length; i++) diff |= mac[i] ^ sig[i]
      return diff === 0
    }
    throw notSupported(`verify ${name}`)
  },

  async encrypt(algorithm, key, data) {
    if (algName(algorithm) !== 'AES-GCM') throw notSupported('encrypt')
    const aad = algorithm.additionalData ? u8(algorithm.additionalData) : undefined
    return out(gcm(key[SHIM].raw, u8(algorithm.iv), aad).encrypt(u8(data)))
  },

  async decrypt(algorithm, key, data) {
    if (algName(algorithm) !== 'AES-GCM') throw notSupported('decrypt')
    const aad = algorithm.additionalData ? u8(algorithm.additionalData) : undefined
    try {
      return out(gcm(key[SHIM].raw, u8(algorithm.iv), aad).decrypt(u8(data)))
    } catch {
      const e = new Error('The operation failed for an operation-specific reason')
      e.name = 'OperationError'
      throw e
    }
  },

  async deriveBits(algorithm, baseKey, length) {
    const name = algName(algorithm)
    const bytes = length / 8
    if (name === 'PBKDF2') {
      if (hashName(algorithm.hash) !== 'SHA-256') throw notSupported('PBKDF2 hash')
      return out((await pbkdf2Impl(baseKey[SHIM].raw, u8(algorithm.salt), algorithm.iterations, bytes)).slice(0, bytes))
    }
    if (name === 'HKDF') {
      return out(hkdf(sha256, baseKey[SHIM].raw, u8(algorithm.salt), u8(algorithm.info), bytes))
    }
    if (name === 'ECDH') {
      // WebCrypto ECDH returns the x coordinate of the shared point
      if (native) return out((await native.ecdh(baseKey[SHIM].d, algorithm.public[SHIM].pub)).slice(0, bytes))
      const shared = p256.getSharedSecret(baseKey[SHIM].d, algorithm.public[SHIM].pub, true).slice(1)
      return out(shared.slice(0, bytes))
    }
    throw notSupported(`deriveBits ${name}`)
  },

  async deriveKey(algorithm, baseKey, derivedAlgo, extractable, usages) {
    const target = algName(derivedAlgo)
    const bits = derivedAlgo.length || 256
    const raw = new Uint8Array(await this.deriveBits(algorithm, baseKey, bits))
    if (target === 'AES-GCM') return new ShimKey('secret', { name: target, length: bits }, extractable, usages, { raw })
    if (target === 'HMAC') return new ShimKey('secret', { name: target, hash: { name: 'SHA-256' }, length: bits }, extractable, usages, { raw })
    throw notSupported(`deriveKey → ${target}`)
  },
}
