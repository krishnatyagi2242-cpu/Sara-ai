package com.saraai.jarvis

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.TextUtils
import android.util.DisplayMetrics
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

class SaraAccessibilityService : AccessibilityService() {

    data class ScreenElement(
        val id: String,
        val role: String,
        val label: String,
        val viewId: String,
        val className: String,
        val clickable: Boolean,
        val editable: Boolean,
        val scrollable: Boolean,
        val isPassword: Boolean,
        val bounds: Rect,
        val node: AccessibilityNodeInfo?
    )

    companion object {
        const val CHANNEL_ID = "sara_smart_touch_channel"
        const val NOTIFICATION_ID = 4102

        const val ACTION_PAUSE_CONTROL = "com.saraai.jarvis.TOUCH_PAUSE"
        const val ACTION_RESUME_CONTROL = "com.saraai.jarvis.TOUCH_RESUME"
        const val ACTION_STOP_CONTROL = "com.saraai.jarvis.TOUCH_STOP"
        const val ACTION_EMERGENCY_STOP = "com.saraai.jarvis.TOUCH_EMERGENCY_STOP"

        @Volatile
        var instance: SaraAccessibilityService? = null
            private set

        @Volatile
        var controlEnabled: Boolean = false

        @Volatile
        var controlState: String = "stopped" // stopped | active | paused | emergency_halted

        @Volatile
        var currentPackageName: String = ""

        @Volatile
        var currentAppName: String = "Unknown"

        @Volatile
        var lastDetectedElementLabel: String = ""

        @Volatile
        var lastActionPerformed: String = ""

        @Volatile
        var stateChangeListener: ((JSONObject) -> Unit)? = null

        private val BLOCKED_SECURITY_PACKAGES = setOf(
            "com.android.vending",
            "com.google.android.apps.nbu.paisa.user",
            "com.phonepe.app",
            "net.one97.paytm",
            "in.org.npci.upiapp",
            "com.whatsapp.w4b",
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.android.settings.biometrics",
            "com.samsung.android.biometrics.app.setting"
        )

        private val BLOCKED_BYPASS_KEYWORDS = listOf(
            "captcha",
            "recaptcha",
            "hcaptcha",
            "i am not a robot",
            "verify you are human",
            "biometric",
            "fingerprint",
            "face unlock",
            "enter pin",
            "enter mpin",
            "upi pin",
            "cvv",
            "passcode",
            "two-factor",
            "2fa"
        )

        private val CONFIRMATION_REQUIRED_KEYWORDS = listOf(
            "pay ",
            "pay ₹",
            "pay $",
            "checkout",
            "place order",
            "buy now",
            "purchase",
            "subscribe",
            "confirm payment",
            "send",
            "call",
            "dial",
            "delete",
            "remove account",
            "deactivate",
            "uninstall",
            "erase",
            "submit",
            "privacy",
            "security",
            "permission"
        )

        fun isAccessibilityServiceEnabledInSettings(context: Context): Boolean {
            val expectedComponent = "${context.packageName}/${SaraAccessibilityService::class.java.name}"
            val expectedShort = "${context.packageName}/.SaraAccessibilityService"
            val enabledServices = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: return false
            val splitter = TextUtils.SimpleStringSplitter(':')
            splitter.setString(enabledServices)
            while (splitter.hasNext()) {
                val component = splitter.next()
                if (component.equals(expectedComponent, ignoreCase = true) ||
                    component.equals(expectedShort, ignoreCase = true)
                ) {
                    return true
                }
            }
            return instance != null
        }

        fun getSnapshotJson(context: Context): JSONObject {
            val permGranted = isAccessibilityServiceEnabledInSettings(context)
            return JSONObject().apply {
                put("permissionGranted", permGranted)
                put("serviceBound", instance != null)
                put("enabled", controlEnabled)
                put("controlState", if (!permGranted) "disabled" else controlState)
                put("currentPackage", currentPackageName)
                put("currentAppName", currentAppName)
                put("lastDetectedElement", lastDetectedElementLabel)
                put("lastActionPerformed", lastActionPerformed)
                put("indicatorVisible", controlState == "active" && instance != null)
            }
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())

    private val controlReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                ACTION_PAUSE_CONTROL -> pauseControl()
                ACTION_RESUME_CONTROL -> resumeControl()
                ACTION_STOP_CONTROL -> stopControl()
                ACTION_EMERGENCY_STOP -> triggerEmergencyStop()
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        ensureNotificationChannel()
        val filter = IntentFilter().apply {
            addAction(ACTION_PAUSE_CONTROL)
            addAction(ACTION_RESUME_CONTROL)
            addAction(ACTION_STOP_CONTROL)
            addAction(ACTION_EMERGENCY_STOP)
        }
        ContextCompat.registerReceiver(
            this,
            controlReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        emitStateUpdate("accessibility_connected")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val pkg = event.packageName?.toString() ?: ""
        if (pkg.isNotBlank() && pkg != packageName) {
            currentPackageName = pkg
            currentAppName = resolveAppLabel(pkg)
        }
        if (controlState == "active") {
            val desc = event.contentDescription?.toString()?.trim()
            val txt = event.text?.firstOrNull()?.toString()?.trim()
            val label = when {
                !txt.isNullOrBlank() -> txt
                !desc.isNullOrBlank() -> desc
                else -> null
            }
            if (!label.isNullOrBlank() && label.length <= 80) {
                lastDetectedElementLabel = label
            }
        }
    }

    override fun onInterrupt() {
        pauseControl()
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(controlReceiver)
        } catch (_: Exception) {
        }
        clearIndicatorNotification()
        controlEnabled = false
        controlState = "stopped"
        instance = null
        emitStateUpdate("accessibility_disconnected")
        super.onDestroy()
    }

    private fun resolveAppLabel(pkg: String): String {
        return try {
            val ai = packageManager.getApplicationInfo(pkg, 0)
            packageManager.getApplicationLabel(ai).toString()
        } catch (_: Exception) {
            pkg
        }
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Sara Smart Touch Control",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Visible status indicator while Sara Smart Touch Control is active or paused."
                setShowBadge(false)
            }
            mgr.createNotificationChannel(channel)
        }
    }

    private fun updateIndicatorNotification() {
        val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (controlState != "active" && controlState != "paused") {
            mgr.cancel(NOTIFICATION_ID)
            return
        }
        ensureNotificationChannel()

        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }

        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            this.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(SaraWidgetIntentHelper.EXTRA_WIDGET_TARGET, "touch")
        }
        val openAppPending = PendingIntent.getActivity(this, 610, openAppIntent, flags)

        val toggleIntent = Intent(
            if (controlState == "active") ACTION_PAUSE_CONTROL else ACTION_RESUME_CONTROL
        ).setPackage(packageName)
        val togglePending = PendingIntent.getBroadcast(this, 611, toggleIntent, flags)

        val stopIntent = Intent(ACTION_STOP_CONTROL).setPackage(packageName)
        val stopPending = PendingIntent.getBroadcast(this, 612, stopIntent, flags)

        val title = if (controlState == "active") {
            "Sara Smart Touch Active"
        } else {
            "Sara Smart Touch Paused"
        }
        val body = if (controlState == "active") {
            "Screen interaction authorized on $currentAppName. Tap Stop anytime."
        } else {
            "Screen gestures paused. Tap Resume or Stop."
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openAppPending)
            .addAction(
                0,
                if (controlState == "active") "Pause" else "Resume",
                togglePending
            )
            .addAction(0, "Stop", stopPending)

        mgr.notify(NOTIFICATION_ID, builder.build())
    }

    private fun clearIndicatorNotification() {
        val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        mgr.cancel(NOTIFICATION_ID)
    }

    private fun emitStateUpdate(reason: String) {
        val payload = getSnapshotJson(this).apply {
            put("reason", reason)
        }
        stateChangeListener?.invoke(payload)
    }

    fun startControl(): JSONObject {
        controlEnabled = true
        controlState = "active"
        lastActionPerformed = "Screen control started"
        updateIndicatorNotification()
        emitStateUpdate("started")
        return getSnapshotJson(this)
    }

    fun pauseControl(): JSONObject {
        if (controlState == "active") {
            controlState = "paused"
            lastActionPerformed = "Screen control paused"
            updateIndicatorNotification()
            emitStateUpdate("paused")
        }
        return getSnapshotJson(this)
    }

    fun resumeControl(): JSONObject {
        if (controlEnabled && controlState != "emergency_halted") {
            controlState = "active"
            lastActionPerformed = "Screen control resumed"
            updateIndicatorNotification()
            emitStateUpdate("resumed")
        }
        return getSnapshotJson(this)
    }

    fun stopControl(): JSONObject {
        controlEnabled = false
        controlState = "stopped"
        lastActionPerformed = "Screen control stopped"
        clearIndicatorNotification()
        emitStateUpdate("stopped")
        return getSnapshotJson(this)
    }

    fun triggerEmergencyStop(): JSONObject {
        controlEnabled = false
        controlState = "emergency_halted"
        lastActionPerformed = "Emergency Stop activated"
        clearIndicatorNotification()
        emitStateUpdate("emergency_halted")
        return getSnapshotJson(this)
    }

    fun clearEmergencyHalt(): JSONObject {
        if (controlState == "emergency_halted") {
            controlState = "stopped"
            emitStateUpdate("rearmed")
        }
        return getSnapshotJson(this)
    }

    private fun classifyElementRole(node: AccessibilityNodeInfo, label: String, viewId: String): String {
        val lowerLabel = label.lowercase()
        val lowerViewId = viewId.lowercase()
        val cls = node.className?.toString()?.lowercase() ?: ""

        if (node.isPassword) return "text_field"

        val isAdCountdown = Regex("(ad\\s*\\d+[:.]\\d+|will play after|skip ad in \\d+)", RegexOption.IGNORE_CASE)
            .containsMatchIn(lowerLabel)
        if (!isAdCountdown &&
            node.isClickable &&
            (lowerLabel == "skip" ||
                lowerLabel.contains("skip ad") ||
                lowerLabel.contains("skip ads") ||
                lowerViewId.contains("skip_ad"))
        ) {
            return "skip_ad"
        }

        if (node.isEditable || cls.contains("edittext") || cls.contains("autocompletetextview")) {
            return "text_field"
        }
        if (cls.contains("progressbar") ||
            Regex("\\b(loading|buffering|please wait)\\b").containsMatchIn(lowerLabel)
        ) {
            return "loading"
        }
        if (lowerViewId.contains("error") ||
            Regex("\\b(error|failed|something went wrong|try again|network unavailable)\\b")
                .containsMatchIn(lowerLabel)
        ) {
            return "error"
        }
        if (cls.contains("menu") ||
            lowerViewId.contains("menu") ||
            lowerViewId.contains("overflow") ||
            lowerLabel.contains("more options") ||
            lowerLabel == "menu" ||
            lowerLabel.contains("open drawer")
        ) {
            return "menu"
        }
        if (cls.contains("dialog") || lowerViewId.contains("alert") || lowerViewId.contains("dialog")) {
            return "dialog"
        }
        if (lowerLabel == "play" ||
            lowerLabel == "pause" ||
            lowerLabel.contains("play/pause") ||
            lowerLabel.contains("next video") ||
            lowerLabel.contains("previous video") ||
            lowerViewId.contains("media_")
        ) {
            return "media_control"
        }
        if (lowerLabel.contains("navigate up") ||
            lowerLabel == "back" ||
            lowerLabel == "home" ||
            cls.contains("tab") ||
            lowerViewId.contains("navigation")
        ) {
            return "navigation"
        }
        if (cls.contains("button") || node.isClickable) {
            return "button"
        }
        return "other"
    }

    private fun collectScreenElements(maxElements: Int = 60): List<ScreenElement> {
        val root = rootInActiveWindow ?: return emptyList()
        val pkg = root.packageName?.toString() ?: ""
        if (pkg.isNotBlank() && pkg != packageName) {
            currentPackageName = pkg
            currentAppName = resolveAppLabel(pkg)
        }

        val results = mutableListOf<ScreenElement>()
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var index = 0

        while (queue.isNotEmpty() && results.size < maxElements) {
            val node = queue.removeFirst()
            val rect = Rect()
            node.getBoundsInScreen(rect)

            val rawText = if (node.isPassword) {
                "[PASSWORD_PROTECTED]"
            } else {
                node.text?.toString()?.trim() ?: ""
            }
            val rawDesc = if (node.isPassword) {
                "[PASSWORD_PROTECTED]"
            } else {
                node.contentDescription?.toString()?.trim() ?: ""
            }
            val label = when {
                rawText.isNotBlank() -> rawText
                rawDesc.isNotBlank() -> rawDesc
                else -> ""
            }
            val viewId = node.viewIdResourceName ?: ""
            val cls = node.className?.toString() ?: ""

            val meaningful = label.isNotBlank() || node.isClickable || node.isEditable || node.isScrollable
            if (meaningful && rect.width() > 0 && rect.height() > 0) {
                val role = classifyElementRole(node, label, viewId)
                results.add(
                    ScreenElement(
                        id = "el_${index++}",
                        role = role,
                        label = label.ifBlank { viewId.substringAfterLast('/').ifBlank { cls.substringAfterLast('.') } },
                        viewId = viewId,
                        className = cls,
                        clickable = node.isClickable,
                        editable = node.isEditable,
                        scrollable = node.isScrollable,
                        isPassword = node.isPassword,
                        bounds = rect,
                        node = node
                    )
                )
            }

            for (i in 0 until node.childCount) {
                val child = node.getChild(i)
                if (child != null) {
                    queue.add(child)
                }
            }
        }
        return results
    }

    fun inspectCurrentScreenJson(): JSONObject {
        val elements = collectScreenElements(60)
        val arr = JSONArray()
        val visibleTextParts = mutableListOf<String>()
        var skipAdFound = false
        var skipAdLabel = ""

        for (el in elements) {
            if (!el.isPassword && el.label.isNotBlank() && visibleTextParts.size < 35) {
                visibleTextParts.add(el.label)
            }
            if (el.role == "skip_ad" && !skipAdFound) {
                skipAdFound = true
                skipAdLabel = el.label
            }
            arr.put(JSONObject().apply {
                put("id", el.id)
                put("role", el.role)
                put("label", el.label)
                put("viewId", el.viewId)
                put("clickable", el.clickable)
                put("editable", el.editable)
                put("scrollable", el.scrollable)
                put("isPassword", el.isPassword)
                put("bounds", JSONArray().apply {
                    put(el.bounds.left)
                    put(el.bounds.top)
                    put(el.bounds.right)
                    put(el.bounds.bottom)
                })
            })
        }

        if (elements.isNotEmpty()) {
            lastDetectedElementLabel = elements.first().label
        }

        return JSONObject().apply {
            put("ok", true)
            put("packageName", currentPackageName)
            put("appName", currentAppName)
            put("elements", arr)
            put("ocrText", visibleTextParts.joinToString("\n"))
            put("hasSkipAdButton", skipAdFound)
            put("skipAdLabel", skipAdLabel)
            put("blockedPackage", BLOCKED_SECURITY_PACKAGES.contains(currentPackageName))
            put("capturedAt", System.currentTimeMillis())
        }
    }

    private fun findClickableAncestor(node: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
        var cur = node
        var depth = 0
        while (cur != null && depth < 5) {
            if (cur.isClickable) return cur
            cur = cur.parent
            depth++
        }
        return null
    }

    private fun performTapAt(cx: Float, cy: Float, onResult: (Boolean, String) -> Unit) {
        val path = Path().apply { moveTo(cx, cy) }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 60L)
        val gesture = GestureDescription.Builder().addStroke(stroke).build()
        val dispatched = dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription?) {
                onResult(true, "Tapped screen coordinates (${cx.toInt()}, ${cy.toInt()}).")
            }

            override fun onCancelled(gestureDescription: GestureDescription?) {
                onResult(false, "Gesture cancelled by Android system.")
            }
        }, mainHandler)
        if (!dispatched) {
            onResult(false, "Android rejected touch gesture dispatch.")
        }
    }

    private fun performDirectionalSwipe(direction: String, onResult: (Boolean, String) -> Unit) {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val dm = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getMetrics(dm)
        val w = dm.widthPixels.toFloat().coerceAtLeast(360f)
        val h = dm.heightPixels.toFloat().coerceAtLeast(640f)

        val (startX, startY, endX, endY) = when (direction) {
            "scroll_down" -> listOf(w * 0.5f, h * 0.72f, w * 0.5f, h * 0.28f)
            "scroll_up" -> listOf(w * 0.5f, h * 0.28f, w * 0.5f, h * 0.72f)
            "swipe_left" -> listOf(w * 0.82f, h * 0.5f, w * 0.18f, h * 0.5f)
            else -> listOf(w * 0.18f, h * 0.5f, w * 0.82f, h * 0.5f)
        }

        val path = Path().apply {
            moveTo(startX, startY)
            lineTo(endX, endY)
        }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 280L)
        val gesture = GestureDescription.Builder().addStroke(stroke).build()
        val dispatched = dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription?) {
                onResult(true, "Performed $direction gesture.")
            }

            override fun onCancelled(gestureDescription: GestureDescription?) {
                onResult(false, "Swipe gesture was cancelled by Android.")
            }
        }, mainHandler)
        if (!dispatched) {
            onResult(false, "Unable to dispatch $direction gesture.")
        }
    }

    fun executeTouchAction(
        actionType: String,
        targetLabel: String,
        targetElementId: String,
        textInput: String,
        confirmedByUser: Boolean,
        callback: (JSONObject) -> Unit
    ) {
        if (!controlEnabled || controlState != "active") {
            callback(JSONObject().apply {
                put("ok", false)
                put("blocked", true)
                put("error", "Smart Touch Control is currently $controlState. Start or resume control first.")
            })
            return
        }

        if (BLOCKED_SECURITY_PACKAGES.contains(currentPackageName)) {
            callback(JSONObject().apply {
                put("ok", false)
                put("blocked", true)
                put("error", "Blocked for security: Sara does not automate payment, banking, app billing, or system permission apps ($currentAppName).")
            })
            return
        }

        val combinedCheck = "${targetLabel.lowercase()} ${textInput.lowercase()}"
        if (BLOCKED_BYPASS_KEYWORDS.any { combinedCheck.contains(it) }) {
            callback(JSONObject().apply {
                put("ok", false)
                put("blocked", true)
                put("error", "Security policy blocked interaction: Sara never bypasses CAPTCHA, biometric prompts, PINs, passwords, or 2FA.")
            })
            return
        }

        if (!confirmedByUser && CONFIRMATION_REQUIRED_KEYWORDS.any { combinedCheck.contains(it) }) {
            callback(JSONObject().apply {
                put("ok", false)
                put("requiresConfirmation", true)
                put("error", "User confirmation required before interacting with \"$targetLabel\".")
            })
            return
        }

        val finish = { ok: Boolean, msg: String, elemLabel: String ->
            if (elemLabel.isNotBlank()) lastDetectedElementLabel = elemLabel
            lastActionPerformed = "$actionType: $msg"
            emitStateUpdate("action_executed")
            callback(JSONObject().apply {
                put("ok", ok)
                put("message", msg)
                put("appName", currentAppName)
                put("targetElement", elemLabel)
            })
        }

        when (actionType) {
            "back" -> {
                val ok = performGlobalAction(GLOBAL_ACTION_BACK)
                finish(ok, if (ok) "Navigated back." else "Back action rejected by system.", "System Back")
            }
            "scroll_down", "scroll_up", "swipe_left", "swipe_right" -> {
                val elements = collectScreenElements(60)
                val scrollable = elements.firstOrNull { it.scrollable }?.node
                if (actionType == "scroll_down" && scrollable != null && scrollable.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)) {
                    finish(true, "Scrolled down on $currentAppName.", "Scroll Container")
                    return
                }
                if (actionType == "scroll_up" && scrollable != null && scrollable.performAction(AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)) {
                    finish(true, "Scrolled up on $currentAppName.", "Scroll Container")
                    return
                }
                performDirectionalSwipe(actionType) { ok, msg ->
                    finish(ok, msg, currentAppName)
                }
            }
            "skip_ad" -> {
                val elements = collectScreenElements(60)
                val skipNode = elements.firstOrNull { it.role == "skip_ad" }
                if (skipNode == null) {
                    finish(false, "No legitimate clickable Skip Ad button detected. Sara will not bypass non-skippable ads.", "")
                    return
                }
                if (!confirmedByUser) {
                    callback(JSONObject().apply {
                        put("ok", false)
                        put("requiresConfirmation", true)
                        put("targetElement", skipNode.label)
                        put("error", "Visible \"${skipNode.label}\" button detected. Confirm to press it.")
                    })
                    return
                }
                val target = findClickableAncestor(skipNode.node) ?: skipNode.node
                val clicked = target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
                if (clicked) {
                    finish(true, "Pressed \"${skipNode.label}\".", skipNode.label)
                } else {
                    performTapAt(skipNode.bounds.exactCenterX(), skipNode.bounds.exactCenterY()) { ok, msg ->
                        finish(ok, msg, skipNode.label)
                    }
                }
            }
            "open_menu" -> {
                val elements = collectScreenElements(60)
                val menuEl = elements.firstOrNull { it.role == "menu" }
                if (menuEl == null) {
                    finish(false, "No visible menu button found on $currentAppName.", "")
                    return
                }
                val target = findClickableAncestor(menuEl.node) ?: menuEl.node
                val clicked = target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
                if (clicked) {
                    finish(true, "Opened menu \"${menuEl.label}\".", menuEl.label)
                } else {
                    performTapAt(menuEl.bounds.exactCenterX(), menuEl.bounds.exactCenterY()) { ok, msg ->
                        finish(ok, msg, menuEl.label)
                    }
                }
            }
            "type_text" -> {
                val elements = collectScreenElements(60)
                val field = elements.firstOrNull {
                    it.editable && (targetElementId.isBlank() || it.id == targetElementId) &&
                        (targetLabel.isBlank() || it.label.contains(targetLabel, ignoreCase = true))
                } ?: elements.firstOrNull { it.editable }

                if (field == null || field.node == null) {
                    finish(false, "No editable text field found on $currentAppName.", "")
                    return
                }
                if (field.isPassword) {
                    finish(false, "Blocked: Sara will never type into or read password fields.", field.label)
                    return
                }
                field.node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
                val args = Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, textInput)
                }
                val typed = field.node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
                finish(
                    typed,
                    if (typed) "Entered text into \"${field.label}\"." else "Target app refused programmatic text entry.",
                    field.label
                )
            }
            "tap" -> {
                val elements = collectScreenElements(60)
                val match = when {
                    targetElementId.isNotBlank() -> elements.firstOrNull { it.id == targetElementId }
                    targetLabel.isNotBlank() -> elements.firstOrNull {
                        it.label.equals(targetLabel, ignoreCase = true)
                    } ?: elements.firstOrNull {
                        it.label.contains(targetLabel, ignoreCase = true)
                    }
                    else -> null
                }
                if (match == null) {
                    finish(false, "Target element \"$targetLabel\" could not be verified on screen.", "")
                    return
                }
                if (match.isPassword || BLOCKED_BYPASS_KEYWORDS.any { match.label.lowercase().contains(it) }) {
                    finish(false, "Blocked: element \"${match.label}\" is security-protected.", match.label)
                    return
                }
                if (!confirmedByUser && CONFIRMATION_REQUIRED_KEYWORDS.any { match.label.lowercase().contains(it) }) {
                    callback(JSONObject().apply {
                        put("ok", false)
                        put("requiresConfirmation", true)
                        put("targetElement", match.label)
                        put("error", "Confirmation required before tapping \"${match.label}\".")
                    })
                    return
                }
                val clickable = findClickableAncestor(match.node) ?: match.node
                val clicked = clickable?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
                if (clicked) {
                    finish(true, "Tapped \"${match.label}\" on $currentAppName.", match.label)
                } else {
                    performTapAt(match.bounds.exactCenterX(), match.bounds.exactCenterY()) { ok, msg ->
                        finish(ok, msg, match.label)
                    }
                }
            }
            else -> finish(false, "Unsupported touch action \"$actionType\".", "")
        }
    }
}
