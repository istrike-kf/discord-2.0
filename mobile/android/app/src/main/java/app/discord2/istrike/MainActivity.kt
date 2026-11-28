package app.discord2.istrike

import android.app.PictureInPictureParams
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  // react-native-screens cannot restore its saved fragments after Android
  // recreates the activity (font size, dark mode, process death…): start fresh
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "Discord2"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  // ---------- picture-in-picture (watching someone's screen) ----------

  /** Android 8–11: leaving the app (home button/gesture) enters PiP if a screen is being watched. */
  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    if (pipEnabled && Build.VERSION.SDK_INT in 26..30) enterPip()
  }

  fun enterPip(): Boolean {
    if (Build.VERSION.SDK_INT < 26) return false
    return try {
      enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(pipAspect).build())
    } catch (_: Exception) {
      false
    }
  }

  override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    D2CallModule.instance.get()?.emitPip(isInPictureInPictureMode)
  }

  companion object {
    @Volatile var pipEnabled = false
    @Volatile var pipAspect = Rational(16, 9)
  }
}
