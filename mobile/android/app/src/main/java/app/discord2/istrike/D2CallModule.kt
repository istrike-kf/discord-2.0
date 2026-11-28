package app.discord2.istrike

import android.Manifest
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.UiThreadUtil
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

  /** "landscape" locks sideways (sensor picks which side), anything else follows the phone. */
  @ReactMethod
  fun setOrientation(mode: String) {
    val activity = ctx.currentActivity ?: return
    UiThreadUtil.runOnUiThread {
      activity.requestedOrientation =
        if (mode == "landscape") ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    }
  }

  /** Full screen: hide status and navigation bars (swipe from the edge shows them briefly). */
  @ReactMethod
  fun setImmersive(on: Boolean) {
    val activity = ctx.currentActivity ?: return
    UiThreadUtil.runOnUiThread {
      val ctl = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
      if (on) {
        ctl.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        ctl.hide(WindowInsetsCompat.Type.systemBars())
      } else {
        ctl.show(WindowInsetsCompat.Type.systemBars())
      }
    }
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
