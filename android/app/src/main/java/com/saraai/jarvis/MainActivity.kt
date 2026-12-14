package com.saraai.jarvis

import android.content.Intent
import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(SaraDeviceControlPlugin::class.java)
        registerPlugin(SaraContinuousMicPlugin::class.java)
        registerPlugin(SaraTouchControlPlugin::class.java)
        super.onCreate(savedInstanceState)
        handleWidgetIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleWidgetIntent(intent)
    }

    private fun handleWidgetIntent(incoming: Intent?) {
        val target = incoming?.getStringExtra(SaraWidgetIntentHelper.EXTRA_WIDGET_TARGET)
        if (!target.isNullOrBlank()) {
            SaraWidgetIntentHelper.storePendingTarget(this, target)
            SaraDeviceControlPlugin.notifyWidgetTarget(target)
            incoming.removeExtra(SaraWidgetIntentHelper.EXTRA_WIDGET_TARGET)
        }
    }
}
