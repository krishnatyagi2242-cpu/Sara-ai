package com.saraai.jarvis

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.Settings
import android.view.KeyEvent
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission

@CapacitorPlugin(
    name = "SaraDeviceControl",
    permissions = [
        Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO]),
        Permission(alias = "camera", strings = [Manifest.permission.CAMERA]),
        Permission(alias = "contacts", strings = [Manifest.permission.READ_CONTACTS]),
        Permission(alias = "phone", strings = [Manifest.permission.CALL_PHONE]),
        Permission(alias = "sms", strings = [Manifest.permission.SEND_SMS]),
        Permission(alias = "receive_sms", strings = [Manifest.permission.RECEIVE_SMS])
    ]
)
class SaraDeviceControlPlugin : Plugin() {

    private var torchEnabled = false

    @PluginMethod
    fun setFlashlight(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        try {
            val cameraId = cameraManager.cameraIdList.firstOrNull { id ->
                val chars = cameraManager.getCameraCharacteristics(id)
                chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            }
            if (cameraId == null) {
                call.reject("No camera flash unit available on this device.")
                return
            }
            cameraManager.setTorchMode(cameraId, enabled)
            torchEnabled = enabled
            call.resolve(JSObject().put("enabled", torchEnabled))
        } catch (e: Exception) {
            call.reject("Unable to toggle flashlight: ${e.localizedMessage}")
        }
    }

    @PluginMethod
    fun setVolume(call: PluginCall) {
        val stream = call.getString("stream", "music")
        val levelPercent = (call.getInt("level", 50) ?: 50).coerceIn(0, 100)
        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val streamType = when (stream) {
            "ring" -> AudioManager.STREAM_RING
            "alarm" -> AudioManager.STREAM_ALARM
            else -> AudioManager.STREAM_MUSIC
        }
        val maxVol = audioManager.getStreamMaxVolume(streamType)
        val targetVol = ((levelPercent / 100.0) * maxVol).toInt().coerceIn(0, maxVol)
        audioManager.setStreamVolume(streamType, targetVol, 0)
        call.resolve(JSObject().put("stream", stream).put("level", levelPercent))
    }

    @PluginMethod
    fun dispatchMediaCommand(call: PluginCall) {
        val command = call.getString("command", "play_pause") ?: "play_pause"
        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val keyCode = when (command) {
            "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
            "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
            "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
            "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
        }
        try {
            val down = KeyEvent(KeyEvent.ACTION_DOWN, keyCode)
            val up = KeyEvent(KeyEvent.ACTION_UP, keyCode)
            audioManager.dispatchMediaKeyEvent(down)
            audioManager.dispatchMediaKeyEvent(up)
            call.resolve(JSObject().put("dispatched", command).put("confirmedByTargetApp", false))
        } catch (e: Exception) {
            call.reject("Media key dispatch failed: ${e.localizedMessage}")
        }
    }

    @PluginMethod
    fun setBrightness(call: PluginCall) {
        val levelPercent = (call.getInt("level", 70) ?: 70).coerceIn(5, 100)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.System.canWrite(context)) {
            val intent = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            call.reject("WRITE_SETTINGS permission required to modify system brightness.")
            return
        }
        val brightnessValue = ((levelPercent / 100.0) * 255).toInt().coerceIn(10, 255)
        Settings.System.putInt(
            context.contentResolver,
            Settings.System.SCREEN_BRIGHTNESS_MODE,
            Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
        )
        Settings.System.putInt(
            context.contentResolver,
            Settings.System.SCREEN_BRIGHTNESS,
            brightnessValue
        )
        call.resolve(JSObject().put("level", levelPercent))
    }

    @PluginMethod
    fun launchApp(call: PluginCall) {
        val packageName = call.getString("packageName") ?: ""
        val fallbackUrl = call.getString("fallbackUrl") ?: ""
        try {
            if (fallbackUrl.isNotEmpty() && packageName.isEmpty()) {
                val webIntent = Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(webIntent)
                call.resolve(JSObject().put("launched", fallbackUrl))
                return
            }
            val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName)
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(launchIntent)
                call.resolve(JSObject().put("launched", packageName))
                return
            }
            if (fallbackUrl.isNotEmpty()) {
                val webIntent = Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(webIntent)
                call.resolve(JSObject().put("launched", fallbackUrl))
                return
            }
            call.reject("Target application is not installed.")
        } catch (e: Exception) {
            call.reject("Failed to launch app: ${e.localizedMessage}")
        }
    }

    @PluginMethod
    fun openSystemSettings(call: PluginCall) {
        val section = call.getString("section", "main") ?: "main"
        val action = when (section) {
            "accessibility" -> Settings.ACTION_ACCESSIBILITY_SETTINGS
            "notifications" -> Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS
            else -> Settings.ACTION_SETTINGS
        }
        val intent = Intent(action).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("opened", section))
    }

    @PluginMethod
    fun openDialer(call: PluginCall) {
        val phoneNumber = call.getString("phoneNumber") ?: ""
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phoneNumber")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("dialed", phoneNumber))
    }

    @PluginMethod
    fun composeSms(call: PluginCall) {
        val phoneNumber = call.getString("phoneNumber") ?: ""
        val message = call.getString("message") ?: ""
        val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$phoneNumber")).apply {
            putExtra("sms_body", message)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("composed", true))
    }

    @PluginMethod
    fun setSystemTimer(call: PluginCall) {
        val seconds = call.getInt("seconds", 60) ?: 60
        val label = call.getString("label", "SARA Timer") ?: "SARA Timer"
        val intent = Intent(AlarmClock.ACTION_SET_TIMER).apply {
            putExtra(AlarmClock.EXTRA_LENGTH, seconds)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("seconds", seconds))
    }

    @PluginMethod
    fun getContacts(call: PluginCall) {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_CONTACTS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            call.reject("READ_CONTACTS permission is required.")
            return
        }
        val list = JSArray()
        val cursor = context.contentResolver.query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            ),
            null,
            null,
            "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC"
        )
        cursor?.use {
            val nameIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
            val numIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
            var count = 0
            while (it.moveToNext() && count < 40) {
                val entry = JSObject()
                entry.put("name", it.getString(nameIdx) ?: "Contact")
                entry.put("phone", it.getString(numIdx) ?: "")
                list.put(entry)
                count++
            }
        }
        call.resolve(JSObject().put("contacts", list))
    }

    @PluginMethod
    fun getOtpPermissionStatus(call: PluginCall) {
        val smsGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECEIVE_SMS
        ) == PackageManager.PERMISSION_GRANTED
        val enabledListeners = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners"
        ) ?: ""
        val notifAccess = enabledListeners.contains(context.packageName)
        call.resolve(
            JSObject()
                .put("smsGranted", smsGranted)
                .put("notificationAccessGranted", notifAccess)
        )
    }

    override fun load() {
        super.load()
        activeInstance = this
    }

    @PluginMethod
    fun getPendingWidgetAction(call: PluginCall) {
        val pending = SaraWidgetIntentHelper.consumePendingTarget(context)
        call.resolve(JSObject().put("target", pending))
    }

    fun emitWidgetTarget(target: String) {
        val data = JSObject().put("target", target)
        notifyListeners("widgetAction", data, true)
    }

    companion object {
        @Volatile
        private var activeInstance: SaraDeviceControlPlugin? = null

        fun notifyWidgetTarget(target: String) {
            activeInstance?.emitWidgetTarget(target)
        }
    }
}
