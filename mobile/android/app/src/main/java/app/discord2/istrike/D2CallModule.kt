package app.discord2.istrike

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.lang.ref.WeakReference

/** Starts/stops the "Em chamada" foreground service and relays its hang-up button to JS. */
class D2CallModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  init {
    instance = WeakReference(this)
  }

  override fun getName() = "D2Call"

  @ReactMethod
  fun start(title: String, text: String) {
    val activity = ctx.currentActivity
    if (Build.VERSION.SDK_INT >= 33 && activity != null &&
      ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
      ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 71)
    }
    val i = Intent(ctx, CallService::class.java).putExtra("title", title).putExtra("text", text)
    try {
      ContextCompat.startForegroundService(ctx, i)
    } catch (_: Exception) {
    }
  }

  @ReactMethod
  fun stop() {
    ctx.stopService(Intent(ctx, CallService::class.java))
  }

  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Int) {}

  fun emitHangup() {
    if (ctx.hasActiveReactInstance()) {
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("D2Hangup", Arguments.createMap())
    }
  }

  companion object {
    var instance: WeakReference<D2CallModule> = WeakReference(null)
  }
}
