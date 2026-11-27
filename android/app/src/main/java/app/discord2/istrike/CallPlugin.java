package app.discord2.istrike;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "Call")
public class CallPlugin extends Plugin {
    private static WeakReference<CallPlugin> instance = new WeakReference<>(null);
    private boolean speakerOn = true;

    @Override
    public void load() {
        instance = new WeakReference<>(this);
    }

    static void emitHangup() {
        CallPlugin p = instance.get();
        if (p != null) p.notifyListeners("hangup", new JSObject());
    }

    @PluginMethod
    public void start(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, 7);
        }
        Intent i = new Intent(ctx, CallService.class);
        i.putExtra("title", call.getString("title", "Em chamada"));
        i.putExtra("text", call.getString("text", "Toque para voltar à chamada"));
        ContextCompat.startForegroundService(ctx, i);
        applyRoute(call.getBoolean("speaker", !headsetConnected()));
        JSObject ret = new JSObject();
        ret.put("speaker", speakerOn);
        ret.put("headset", headsetConnected());
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, CallService.class));
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        if (Build.VERSION.SDK_INT >= 31) am.clearCommunicationDevice();
        else am.setSpeakerphoneOn(false);
        am.setMode(AudioManager.MODE_NORMAL);
        call.resolve();
    }

    @PluginMethod
    public void setSpeaker(PluginCall call) {
        applyRoute(call.getBoolean("on", true));
        JSObject ret = new JSObject();
        ret.put("speaker", speakerOn);
        call.resolve(ret);
    }

    private void applyRoute(boolean speaker) {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
        speakerOn = speaker;
        if (Build.VERSION.SDK_INT >= 31) {
            AudioDeviceInfo target = null;
            for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                int t = d.getType();
                if (speaker && t == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) target = d;
                if (!speaker && target == null && isHeadset(t)) target = d;
                if (!speaker && target == null && t == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) target = d;
            }
            if (!speaker) {
                for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) if (isHeadset(d.getType())) target = d;
            }
            if (target != null) am.setCommunicationDevice(target);
        } else {
            am.setSpeakerphoneOn(speaker);
        }
    }

    private boolean headsetConnected() {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) if (isHeadset(d.getType())) return true;
        return false;
    }

    private static boolean isHeadset(int t) {
        return t == AudioDeviceInfo.TYPE_WIRED_HEADSET
            || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
            || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
            || t == AudioDeviceInfo.TYPE_USB_HEADSET
            || (Build.VERSION.SDK_INT >= 31 && t == AudioDeviceInfo.TYPE_BLE_HEADSET);
    }
}
