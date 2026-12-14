package com.saraai.jarvis

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.RemoteViews

object SaraWidgetIntentHelper {
    const val EXTRA_WIDGET_TARGET = "sara_widget_target"
    const val PREFS_NAME = "sara_widget_prefs"
    const val KEY_PENDING_TARGET = "pending_widget_target"

    fun buildLaunchPendingIntent(
        context: Context,
        target: String,
        requestCode: Int
    ): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_WIDGET_TARGET, target)
            action = "com.saraai.jarvis.WIDGET_ACTION_$target"
        }
        val immutableFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        return PendingIntent.getActivity(context, requestCode, intent, immutableFlag)
    }

    fun storePendingTarget(context: Context, target: String?) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_PENDING_TARGET, target).apply()
    }

    fun consumePendingTarget(context: Context): String? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val value = prefs.getString(KEY_PENDING_TARGET, null)
        if (value != null) {
            prefs.edit().remove(KEY_PENDING_TARGET).apply()
        }
        return value
    }
}

class SaraQuickLaunchWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_sara_quick_launch)
            views.setOnClickPendingIntent(
                R.id.widget_open_home,
                SaraWidgetIntentHelper.buildLaunchPendingIntent(context, "home", 101)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_talk,
                SaraWidgetIntentHelper.buildLaunchPendingIntent(context, "voice", 102)
            )
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}

class SaraQuickActionsWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_sara_shortcuts)
            views.setOnClickPendingIntent(
                R.id.widget_btn_voice,
                SaraWidgetIntentHelper.buildLaunchPendingIntent(context, "voice", 201)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_new_chat,
                SaraWidgetIntentHelper.buildLaunchPendingIntent(context, "new_chat", 202)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_reminder,
                SaraWidgetIntentHelper.buildLaunchPendingIntent(context, "reminder", 203)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_briefing,
                SaraWidgetIntentHelper.buildLaunchPendingIntent(context, "briefing", 204)
            )
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}

class SaraQuickSettingsTileService : TileService() {
    override fun onStartListening() {
        super.onStartListening()
        qsTile?.let { tile ->
            tile.label = "Ask Sara"
            tile.state = Tile.STATE_INACTIVE
            tile.updateTile()
        }
    }

    override fun onClick() {
        super.onClick()
        // Explicitly launches MainActivity to Live Voice Assistant view; never activates background mic silently
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(SaraWidgetIntentHelper.EXTRA_WIDGET_TARGET, "voice")
            action = "com.saraai.jarvis.TILE_VOICE"
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val immutableFlag = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            startActivityAndCollapse(
                PendingIntent.getActivity(this, 301, launchIntent, immutableFlag)
            )
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(launchIntent)
        }
    }
}
