package app.discord2.istrike

import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.Executors
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * PBKDF2-HMAC-SHA256 in native code. The P2P library derives room keys with
 * 600,000 iterations, which would take far too long in JavaScript on a phone.
 * Implemented over raw bytes (not SecretKeyFactory) so any password bytes work.
 */
class D2CryptoModule(ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  private val pool = Executors.newSingleThreadExecutor()

  override fun getName() = "D2Crypto"

  @ReactMethod
  fun pbkdf2(passwordB64: String, saltB64: String, iterations: Int, length: Int, promise: Promise) {
    pool.execute {
      try {
        val out = derive(Base64.decode(passwordB64, Base64.NO_WRAP), Base64.decode(saltB64, Base64.NO_WRAP), iterations, length)
        promise.resolve(Base64.encodeToString(out, Base64.NO_WRAP))
      } catch (e: Exception) {
        promise.reject("pbkdf2", e)
      }
    }
  }

  private fun derive(password: ByteArray, salt: ByteArray, iterations: Int, length: Int): ByteArray {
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
}
