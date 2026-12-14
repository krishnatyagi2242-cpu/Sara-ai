package com.saraai.jarvis

import android.content.Intent
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject

@CapacitorPlugin(name = "SaraTouchControl")
class SaraTouchControlPlugin : Plugin() {

    override fun load() {
        super.load()
        SaraAccessibilityService.stateChangeListener = { json ->
            bridge?.executeOnMainThread {
                notifyListeners("touchStateChanged", JSObject.fromJSONObject(json), true)
            }
        }
    }

    override fun handleOnDestroy() {
        SaraAccessibilityService.stateChangeListener = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val snapshot = SaraAccessibilityService.getSnapshotJson(context)
        call.resolve(JSObject.fromJSONObject(snapshot))
    }

    @PluginMethod
    fun openAccessibilitySettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("opened", true))
    }

    @PluginMethod
    fun startControl(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null || !SaraAccessibilityService.isAccessibilityServiceEnabledInSettings(context)) {
            call.reject("Accessibility permission is not enabled by the user. Open Android Accessibility Settings to grant permission first.")
            return
        }
        val res = svc.startControl()
        call.resolve(JSObject.fromJSONObject(res))
    }

    @PluginMethod
    fun pauseControl(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null) {
            call.resolve(JSObject.fromJSONObject(SaraAccessibilityService.getSnapshotJson(context)))
            return
        }
        call.resolve(JSObject.fromJSONObject(svc.pauseControl()))
    }

    @PluginMethod
    fun resumeControl(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null) {
            call.reject("Accessibility service is not connected.")
            return
        }
        call.resolve(JSObject.fromJSONObject(svc.resumeControl()))
    }

    @PluginMethod
    fun stopControl(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null) {
            SaraAccessibilityService.controlEnabled = false
            SaraAccessibilityService.controlState = "stopped"
            call.resolve(JSObject.fromJSONObject(SaraAccessibilityService.getSnapshotJson(context)))
            return
        }
        call.resolve(JSObject.fromJSONObject(svc.stopControl()))
    }

    @PluginMethod
    fun emergencyStop(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null) {
            SaraAccessibilityService.controlEnabled = false
            SaraAccessibilityService.controlState = "emergency_halted"
            call.resolve(JSObject.fromJSONObject(SaraAccessibilityService.getSnapshotJson(context)))
            return
        }
        call.resolve(JSObject.fromJSONObject(svc.triggerEmergencyStop()))
    }

    @PluginMethod
    fun clearEmergencyHalt(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null) {
            SaraAccessibilityService.controlState = "stopped"
            call.resolve(JSObject.fromJSONObject(SaraAccessibilityService.getSnapshotJson(context)))
            return
        }
        call.resolve(JSObject.fromJSONObject(svc.clearEmergencyHalt()))
    }

    @PluginMethod
    fun inspectCurrentScreen(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null || !SaraAccessibilityService.isAccessibilityServiceEnabledInSettings(context)) {
            call.reject("Accessibility Service is disabled. Enable it in Android Settings first.")
            return
        }
        val screenJson = svc.inspectCurrentScreenJson()
        call.resolve(JSObject.fromJSONObject(screenJson))
    }

    @PluginMethod
    fun performAction(call: PluginCall) {
        val svc = SaraAccessibilityService.instance
        if (svc == null || !SaraAccessibilityService.isAccessibilityServiceEnabledInSettings(context)) {
            call.reject("Accessibility Service is disabled.")
            return
        }
        val actionType = call.getString("actionType", "") ?: ""
        val targetLabel = call.getString("targetLabel", "") ?: ""
        val targetElementId = call.getString("targetElementId", "") ?: ""
        val textInput = call.getString("textInput", "") ?: ""
        val confirmedByUser = call.getBoolean("confirmedByUser", false) ?: false

        svc.executeTouchAction(
            actionType = actionType,
            targetLabel = targetLabel,
            targetElementId = targetElementId,
            textInput = textInput,
            confirmedByUser = confirmedByUser
        ) { resultJson: JSONObject ->
            call.resolve(JSObject.fromJSONObject(resultJson))
        }
    }
}
