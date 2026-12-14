package com.saraai.jarvis

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(
    name = "SaraContinuousMic",
    permissions = [
        Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO]),
        Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])
    ]
)
class SaraContinuousMicPlugin : Plugin() {

    override fun load() {
        super.load()
        SaraContinuousMicService.listener = object : SaraContinuousMicService.MicSessionListener {
            override fun onStateChanged(
                state: String,
                sessionId: String?,
                audioSessionId: Int,
                createCount: Int,
                aecEnabled: Boolean,
                nsEnabled: Boolean,
                detail: String?
            ) {
                val payload = JSObject()
                    .put("type", "state")
                    .put("state", state)
                    .put("sessionId", sessionId)
                    .put("audioSessionId", audioSessionId)
                    .put("createCount", createCount)
                    .put("aecEnabled", aecEnabled)
                    .put("nsEnabled", nsEnabled)
                    .put("detail", detail)
                notifyListeners("micEvent", payload)
            }

            override fun onAudioLevel(level: Double, speechDetected: Boolean) {
                val payload = JSObject()
                    .put("type", "level")
                    .put("level", level)
                    .put("speechDetected", speechDetected)
                notifyListeners("micEvent", payload)
            }

            override fun onUtteranceReady(wavBase64: String, durationMs: Long, sessionId: String?) {
                val payload = JSObject()
                    .put("type", "utterance")
                    .put("wavBase64", wavBase64)
                    .put("mimeType", "audio/wav")
                    .put("durationMs", durationMs)
                    .put("sessionId", sessionId)
                notifyListeners("micEvent", payload)
            }

            override fun onError(message: String, recoverable: Boolean) {
                val payload = JSObject()
                    .put("type", "error")
                    .put("message", message)
                    .put("recoverable", recoverable)
                notifyListeners("micEvent", payload)
            }
        }
    }

    @PluginMethod
    fun startSession(call: PluginCall) {
        val hasMic = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        if (!hasMic) {
            requestPermissionForAlias("microphone", call, "microphonePermissionCallback")
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val hasNotif = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!hasNotif) {
                requestPermissionForAlias("notifications", call, "notificationsPermissionCallback")
                return
            }
        }

        launchServiceAction(SaraContinuousMicService.ACTION_START)
        call.resolve(buildDiagnosticsPayload())
    }

    @PermissionCallback
    private fun microphonePermissionCallback(call: PluginCall) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            startSession(call)
        } else {
            call.reject("Microphone permission denied. Please grant RECORD_AUDIO in Android Settings.")
        }
    }

    @PermissionCallback
    private fun notificationsPermissionCallback(call: PluginCall) {
        // Proceed even if notifications are declined, though Android recommends visible notification permission
        launchServiceAction(SaraContinuousMicService.ACTION_START)
        call.resolve(buildDiagnosticsPayload())
    }

    @PluginMethod
    fun pauseSession(call: PluginCall) {
        launchServiceAction(SaraContinuousMicService.ACTION_PAUSE)
        call.resolve(buildDiagnosticsPayload())
    }

    @PluginMethod
    fun resumeSession(call: PluginCall) {
        launchServiceAction(SaraContinuousMicService.ACTION_RESUME)
        call.resolve(buildDiagnosticsPayload())
    }

    @PluginMethod
    fun stopSession(call: PluginCall) {
        launchServiceAction(SaraContinuousMicService.ACTION_STOP)
        call.resolve(buildDiagnosticsPayload())
    }

    @PluginMethod
    fun setTtsShield(call: PluginCall) {
        val shielded = call.getBoolean("shielded", false) ?: false
        launchServiceAction(
            if (shielded) SaraContinuousMicService.ACTION_TTS_SHIELD_ON
            else SaraContinuousMicService.ACTION_TTS_SHIELD_OFF
        )
        call.resolve(JSObject().put("shielded", shielded))
    }

    @PluginMethod
    fun getSessionDiagnostics(call: PluginCall) {
        call.resolve(buildDiagnosticsPayload())
    }

    private fun launchServiceAction(action: String) {
        val intent = Intent(context, SaraContinuousMicService::class.java).apply {
            this.action = action
        }
        try {
            val needsForegroundStart =
                action == SaraContinuousMicService.ACTION_START ||
                    (action == SaraContinuousMicService.ACTION_RESUME && !SaraContinuousMicService.sessionRunning.get())
            if (needsForegroundStart && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        } catch (e: Exception) {
            notifyListeners(
                "micEvent",
                JSObject()
                    .put("type", "error")
                    .put("message", "Unable to control Android microphone service: ${e.localizedMessage}")
                    .put("recoverable", true)
            )
        }
    }

    private fun buildDiagnosticsPayload(): JSObject {
        return JSObject()
            .put("running", SaraContinuousMicService.sessionRunning.get())
            .put("paused", SaraContinuousMicService.sessionPaused.get())
            .put("ttsShielded", SaraContinuousMicService.ttsShielded.get())
            .put("sessionId", SaraContinuousMicService.currentSessionId)
            .put("audioSessionId", SaraContinuousMicService.currentAudioSessionId)
            .put("createCount", SaraContinuousMicService.audioRecordCreateCount)
            .put("aecEnabled", SaraContinuousMicService.aecActive)
            .put("nsEnabled", SaraContinuousMicService.nsActive)
    }
}
