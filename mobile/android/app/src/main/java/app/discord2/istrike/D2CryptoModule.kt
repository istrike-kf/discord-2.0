package app.discord2.istrike

import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.math.BigInteger
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.interfaces.ECPrivateKey
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPrivateKeySpec
import java.security.spec.ECPublicKeySpec
import java.util.concurrent.Executors
import javax.crypto.KeyAgreement
import javax.crypto.Mac
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Crypto the P2P library needs, done by Android itself (BoringSSL) instead of
 * pure JavaScript: P-256 keys, ECDSA and ECDH are hundreds of times faster here,
 * which keeps the connection handshake well under the library's 10 s limit.
 * All byte arrays travel as base64.
 */
class D2CryptoModule(ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  private val pool = Executors.newFixedThreadPool(2)
  private val b64 = { s: String -> Base64.decode(s, Base64.NO_WRAP) }
  private val e64 = { b: ByteArray -> Base64.encodeToString(b, Base64.NO_WRAP) }

  private val params: ECParameterSpec by lazy {
    AlgorithmParameters.getInstance("EC").apply { init(ECGenParameterSpec("secp256r1")) }.getParameterSpec(ECParameterSpec::class.java)
  }

  override fun getName() = "D2Crypto"

  private fun run(promise: Promise, block: () -> Any?) {
    pool.execute {
      try {
        promise.resolve(block())
      } catch (e: Exception) {
        promise.reject("d2crypto", e.message, e)
      }
    }
  }

  // ---------- PBKDF2-HMAC-SHA256 ----------
  @ReactMethod
  fun pbkdf2(passwordB64: String, saltB64: String, iterations: Int, length: Int, promise: Promise) = run(promise) {
    val pw = b64(passwordB64)
    val salt = b64(saltB64)
    val out = try {
      // Native PBKDF2 (fast). Room secrets are ASCII, so the char[] round trip is exact.
      val spec = PBEKeySpec(String(pw, Charsets.UTF_8).toCharArray(), salt, iterations, length * 8)
      val k = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
      if (String(pw, Charsets.UTF_8).toByteArray(Charsets.UTF_8).contentEquals(pw)) k else manualPbkdf2(pw, salt, iterations, length)
    } catch (_: Exception) {
      manualPbkdf2(pw, salt, iterations, length)
    }
    e64(out)
  }

  private fun manualPbkdf2(password: ByteArray, salt: ByteArray, iterations: Int, length: Int): ByteArray {
    require(password.isNotEmpty()) { "empty password" }
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(SecretKeySpec(password, "HmacSHA256"))
    val hLen = 32
    val blocks = (length + hLen - 1) / hLen
    val result = ByteArray(blocks * hLen)
    for (i in 1..blocks) {
      mac.update(salt)
      mac.update(byteArrayOf((i ushr 24).toByte(), (i ushr 16).toByte(), (i ushr 8).toByte(), i.toByte()))
      var u = mac.doFinal()
      val t = u.copyOf()
      for (n in 1 until iterations) {
        u = mac.doFinal(u)
        for (k in t.indices) t[k] = (t[k].toInt() xor u[k].toInt()).toByte()
      }
      System.arraycopy(t, 0, result, (i - 1) * hLen, hLen)
    }
    return result.copyOf(length)
  }

  // ---------- P-256 ----------
  private fun fixed32(n: BigInteger): ByteArray {
    val raw = n.toByteArray()
    return when {
      raw.size == 32 -> raw
      raw.size > 32 -> raw.copyOfRange(raw.size - 32, raw.size)
      else -> ByteArray(32 - raw.size) + raw
    }
  }

  private fun pubBytes(w: ECPoint) = byteArrayOf(4) + fixed32(w.affineX) + fixed32(w.affineY)

  private fun publicKey(raw: ByteArray): ECPublicKey {
    require(raw.size == 65 && raw[0] == 4.toByte()) { "bad public key" }
    val x = BigInteger(1, raw.copyOfRange(1, 33))
    val y = BigInteger(1, raw.copyOfRange(33, 65))
    return KeyFactory.getInstance("EC").generatePublic(ECPublicKeySpec(ECPoint(x, y), params)) as ECPublicKey
  }

  private fun privateKey(d: ByteArray): ECPrivateKey =
    KeyFactory.getInstance("EC").generatePrivate(ECPrivateKeySpec(BigInteger(1, d), params)) as ECPrivateKey

  /** New key pair → { d, pub } (32-byte scalar, 65-byte uncompressed point). */
  @ReactMethod
  fun p256Generate(promise: Promise) = run(promise) {
    val kp = KeyPairGenerator.getInstance("EC").apply { initialize(ECGenParameterSpec("secp256r1")) }.generateKeyPair()
    Arguments.createMap().apply {
      putString("d", e64(fixed32((kp.private as ECPrivateKey).s)))
      putString("pub", e64(pubBytes((kp.public as ECPublicKey).w)))
    }
  }

  /** ECDSA-SHA256 signature in IEEE P1363 form (r || s, 64 bytes), like WebCrypto. */
  @ReactMethod
  fun p256Sign(dB64: String, msgB64: String, promise: Promise) = run(promise) {
    val sig = Signature.getInstance("SHA256withECDSA").apply {
      initSign(privateKey(b64(dB64)))
      update(b64(msgB64))
    }.sign()
    e64(derToP1363(sig))
  }

  @ReactMethod
  fun p256Verify(pubB64: String, sigB64: String, msgB64: String, promise: Promise) = run(promise) {
    try {
      Signature.getInstance("SHA256withECDSA").apply {
        initVerify(publicKey(b64(pubB64)))
        update(b64(msgB64))
      }.verify(p1363ToDer(b64(sigB64)))
    } catch (_: Exception) {
      false
    }
  }

  /** ECDH shared secret: the x coordinate (32 bytes), like WebCrypto deriveBits. */
  @ReactMethod
  fun p256Ecdh(dB64: String, pubB64: String, promise: Promise) = run(promise) {
    val ka = KeyAgreement.getInstance("ECDH").apply {
      init(privateKey(b64(dB64)))
      doPhase(publicKey(b64(pubB64)), true)
    }
    e64(ka.generateSecret())
  }

  private fun derToP1363(der: ByteArray): ByteArray {
    // SEQUENCE { INTEGER r, INTEGER s }
    var i = 2
    if (der[1].toInt() and 0x80 != 0) i = 2 + (der[1].toInt() and 0x7f)
    require(der[i] == 0x02.toByte())
    val rLen = der[i + 1].toInt()
    val r = BigInteger(1, der.copyOfRange(i + 2, i + 2 + rLen))
    i += 2 + rLen
    require(der[i] == 0x02.toByte())
    val sLen = der[i + 1].toInt()
    val s = BigInteger(1, der.copyOfRange(i + 2, i + 2 + sLen))
    return fixed32(r) + fixed32(s)
  }

  private fun p1363ToDer(sig: ByteArray): ByteArray {
    require(sig.size == 64)
    fun int(b: ByteArray): ByteArray {
      var v = b.dropWhile { it == 0.toByte() }.toByteArray()
      if (v.isEmpty()) v = byteArrayOf(0)
      if (v[0].toInt() and 0x80 != 0) v = byteArrayOf(0) + v
      return byteArrayOf(0x02, v.size.toByte()) + v
    }
    val body = int(sig.copyOfRange(0, 32)) + int(sig.copyOfRange(32, 64))
    return byteArrayOf(0x30, body.size.toByte()) + body
  }
}
