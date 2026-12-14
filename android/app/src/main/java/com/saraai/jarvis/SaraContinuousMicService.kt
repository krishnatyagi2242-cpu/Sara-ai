package com.saraai.jarvis

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.IBinder
import android.os.Process
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.sqrt

/**
 * Foreground Service owning ONE continuous AudioRecord capture session.
 * AudioRecord starts when user taps Start Listening and remains active across:
 * - Listening, VAD speech detection, command processing, AI replies, and TTS playback (gated).
 * Only explicit Stop Listening (or notification Stop / OS revocation) stops AudioRecord.
 */
class SaraContinuousMicService : Service() {

    interface MicSessionListener {
        fun onStateChanged(
            state: String,
            sessionId: String?,
            audioSessionId: Int,
            createCount: Int,
            aecEnabled: Boolean,
            nsEnabled: Boolean,
            detail: String?
        )
        fun onAudioLevel(level: Double, speechDetected: Boolean)
        fun onUtteranceReady(wavBase64: String, durationMs: Long, sessionId: String?)
        fun onError(message: String, recoverable: Boolean)
    }

    companion object {
        const val CHANNEL_ID = "sara_continuous_mic_channel"
        const val NOTIFICATION_ID = 4401

        const val ACTION_START = "com.saraai.jarvis.MIC_START"
        const val ACTION_PAUSE = "com.saraai.jarvis.MIC_PAUSE"
        const val ACTION_RESUME = "com.saraai.jarvis.MIC_RESUME"
        const val ACTION_STOP = "com.saraai.jarvis.MIC_STOP"
        const val ACTION_TTS_SHIELD_ON = "com.saraai.jarvis.MIC_SHIELD_ON"
        const val ACTION_TTS_SHIELD_OFF = "com.saraai.jarvis.MIC_SHIELD_OFF"

        private const val SAMPLE_RATE = 16000
        private const val CHANNEL_CONFIG = AudioFormat.CHANNEL_IN_MONO
        private const val AUDIO_FORMAT = AudioFormat.ENCODING_PCM_16BIT
        private const val FRAME_SAMPLES = 640 // 40ms @ 16kHz
        private const val PRE_ROLL_MAX_FRAMES = 8 // ~320ms
        private const val TRAILING_SILENCE_MS = 1350L
        private const val MAX_UTTERANCE_MS = 18000L
        private const val TTS_ECHO_TAIL_MS = 280L

        @Volatile
        var listener: MicSessionListener? = null

        @Volatile
        var activeInstance: SaraContinuousMicService? = null

        val sessionRunning = AtomicBoolean(false)
        val sessionPaused = AtomicBoolean(false)
        val ttsShielded = AtomicBoolean(false)
        val shieldCooldownUntilMs = AtomicLong(0L)
        @Volatile
        var currentSessionId: String? = null
        @Volatile
        var audioRecordCreateCount: Int = 0
        @Volatile
        var currentAudioSessionId: Int = 0
        @Volatile
        var aecActive: Boolean = false
        @Volatile
        var nsActive: Boolean = false
    }

    private var audioRecord: AudioRecord? = null
    private var echoCanceler: AcousticEchoCanceler? = null
    private var noiseSuppressor: NoiseSuppressor? = null
    private var agc: AutomaticGainControl? = null
    private var captureThread: Thread? = null
    private var audioManager: AudioManager? = null
    private var focusRequest: AudioFocusRequest? = null

    private val focusListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS -> {
                sessionPaused.set(true)
                updateNotification("Microphone paused — audio focus taken by another app")
                notifyState("paused", "Audio focus lost to another app. Tap Resume when ready.")
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                // Keep AudioRecord open without destroying capture session
                if (sessionRunning.get() && !sessionPaused.get()) {
                    notifyState("shielded", "Audio temporarily ducked during system prompt")
                }
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                if (sessionRunning.get() && !sessionPaused.get() && !ttsShielded.get()) {
                    updateNotification("Listening continuously · Tap Stop anytime")
                    notifyState("listening", null)
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        activeInstance = this
        audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                startContinuousCapture()
            }
            ACTION_PAUSE -> {
                if (sessionRunning.get()) {
                    sessionPaused.set(true)
                    updateNotification("Microphone paused (session alive) · Tap Resume or Stop")
                    notifyState("paused", "Paused by user")
                }
            }
            ACTION_RESUME -> {
                if (sessionRunning.get()) {
                    sessionPaused.set(false)
                    updateNotification("Listening continuously · Tap Stop anytime")
                    notifyState(if (ttsShielded.get()) "shielded" else "listening", null)
                } else {
                    startContinuousCapture()
                }
            }
            ACTION_TTS_SHIELD_ON -> {
                ttsShielded.set(true)
                if (sessionRunning.get() && !sessionPaused.get()) {
                    updateNotification("Sara speaking (mic shielded, capture active)")
                    notifyState("shielded", "Sara TTS active — mic gated to prevent self-echo")
                }
            }
            ACTION_TTS_SHIELD_OFF -> {
                ttsShielded.set(false)
                shieldCooldownUntilMs.set(System.currentTimeMillis() + TTS_ECHO_TAIL_MS)
                if (sessionRunning.get() && !sessionPaused.get()) {
                    updateNotification("Listening continuously · Speak anytime")
                    notifyState("listening", null)
                }
            }
            ACTION_STOP -> {
                stopContinuousCapture("stopped")
            }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        stopContinuousCapture("destroyed")
        activeInstance = null
        super.onDestroy()
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Never secretly keep recording if the user swipes away the app unless explicitly resumed
        stopContinuousCapture("task-removed")
        super.onTaskRemoved(rootIntent)
    }

    private fun startForegroundCompat(notification: Notification): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
            true
        } catch (e: Exception) {
            listener?.onError(
                "Android foreground microphone service blocked (${e.localizedMessage ?: "restricted"}). Bring Sara to foreground and retry.",
                true
            )
            false
        }
    }

    private fun startContinuousCapture() {
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        if (!granted) {
            listener?.onError(
                "Microphone permission (RECORD_AUDIO) is denied. Enable it in Android Settings.",
                false
            )
            stopSelf()
            return
        }

        val notif = buildNotification("Listening continuously · Tap Stop anytime", paused = false)
        if (!startForegroundCompat(notif)) {
            stopSelf()
            return
        }

        // If already running with active AudioRecord, keep the SAME AudioRecord instance!
        if (sessionRunning.get() && audioRecord?.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
            sessionPaused.set(false)
            notifyState(if (ttsShielded.get()) "shielded" else "listening", null)
            return
        }

        val minBuf = AudioRecord.getMinBufferSize(SAMPLE_RATE, CHANNEL_CONFIG, AUDIO_FORMAT)
        if (minBuf <= 0) {
            listener?.onError("Device microphone hardware failed to report a valid PCM buffer size.", false)
            stopContinuousCapture("error")
            return
        }
        val bufferSize = maxOf(minBuf * 2, FRAME_SAMPLES * 2 * 8)

        val record = try {
            AudioRecord(
                MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                SAMPLE_RATE,
                CHANNEL_CONFIG,
                AUDIO_FORMAT,
                bufferSize
            )
        } catch (e: Exception) {
            listener?.onError("Unable to initialize AudioRecord: ${e.localizedMessage}", true)
            stopContinuousCapture("error")
            return
        }

        if (record.state != AudioRecord.STATE_INITIALIZED) {
            record.release()
            listener?.onError("AudioRecord initialization failed — microphone may be in use by another app.", true)
            stopContinuousCapture("error")
            return
        }

        // Attach Acoustic Echo Cancellation + Noise Suppression when device supports them
        val audioSession = record.audioSessionId
        currentAudioSessionId = audioSession
        audioRecordCreateCount += 1
        currentSessionId = "and-mic-${System.currentTimeMillis()}"

        if (AcousticEchoCanceler.isAvailable()) {
            echoCanceler = AcousticEchoCanceler.create(audioSession)?.apply { enabled = true }
            aecActive = echoCanceler?.enabled == true
        } else {
            aecActive = false
        }
        if (NoiseSuppressor.isAvailable()) {
            noiseSuppressor = NoiseSuppressor.create(audioSession)?.apply { enabled = true }
            nsActive = noiseSuppressor?.enabled == true
        } else {
            nsActive = false
        }
        if (AutomaticGainControl.isAvailable()) {
            agc = AutomaticGainControl.create(audioSession)?.apply { enabled = true }
        }

        requestFocus()

        try {
            record.startRecording()
        } catch (e: Exception) {
            releaseAudioEffects()
            record.release()
            listener?.onError("AudioRecord could not start recording: ${e.localizedMessage}", true)
            stopContinuousCapture("error")
            return
        }

        audioRecord = record
        sessionRunning.set(true)
        sessionPaused.set(false)
        notifyState("listening", null)

        captureThread = Thread({
            Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
            runVadCaptureLoop(record)
        }, "SaraContinuousAudioRecord").apply {
            start()
        }
    }

    private fun runVadCaptureLoop(record: AudioRecord) {
        val frameShorts = ShortArray(FRAME_SAMPLES)
        val preRoll = ArrayDeque<ByteArray>(PRE_ROLL_MAX_FRAMES)
        val speechBytes = ByteArrayOutputStream()

        var speechActive = false
        var speechStartedAt = 0L
        var lastSpeechAt = 0L
        var noiseFloor = 0.012
        var lastLevelEmitAt = 0L

        while (sessionRunning.get()) {
            val readCount = try {
                record.read(frameShorts, 0, frameShorts.size)
            } catch (_: Throwable) {
                -1
            }

            if (readCount < 0) {
                if (sessionRunning.get()) {
                    listener?.onError("AudioRecord stream interrupted (code $readCount).", true)
                    stopContinuousCapture("error")
                }
                break
            }
            if (readCount == 0) continue

            val now = System.currentTimeMillis()
            val pausedNow = sessionPaused.get()
            val shieldedNow = ttsShielded.get() || now < shieldCooldownUntilMs.get()

            // Discard frames quietly while Paused or while Sara TTS Shield is active (AudioRecord stays OPEN!)
            if (pausedNow || shieldedNow) {
                if (speechActive) {
                    speechActive = false
                    speechBytes.reset()
                }
                preRoll.clear()
                if (now - lastLevelEmitAt >= 90) {
                    lastLevelEmitAt = now
                    listener?.onAudioLevel(0.0, false)
                }
                continue
            }

            var sumSq = 0.0
            for (i in 0 until readCount) {
                val normalized = frameShorts[i] / 32768.0
                sumSq += normalized * normalized
            }
            val rms = sqrt(sumSq / readCount)
            val uiLevel = (rms * 5.8).coerceIn(0.0, 1.0)

            val byteBuf = ByteBuffer.allocate(readCount * 2).order(ByteOrder.LITTLE_ENDIAN)
            for (i in 0 until readCount) {
                byteBuf.putShort(frameShorts[i])
            }
            val pcmBytes = byteBuf.array()

            val threshold = (noiseFloor * 2.4).coerceIn(0.018, 0.065)
            val isSpeechFrame = rms > threshold

            if (!speechActive) {
                // Adapt ambient noise floor slowly when idle
                noiseFloor = noiseFloor * 0.96 + rms.coerceAtMost(0.03) * 0.04
                if (preRoll.size >= PRE_ROLL_MAX_FRAMES) {
                    preRoll.removeFirst()
                }
                preRoll.addLast(pcmBytes)

                if (isSpeechFrame) {
                    speechActive = true
                    speechStartedAt = now
                    lastSpeechAt = now
                    speechBytes.reset()
                    for (buffered in preRoll) {
                        speechBytes.write(buffered)
                    }
                    preRoll.clear()
                    notifyState("speech-detected", null)
                }
            } else {
                speechBytes.write(pcmBytes)
                if (isSpeechFrame) {
                    lastSpeechAt = now
                }
                val silenceElapsed = now - lastSpeechAt
                val utteranceElapsed = now - speechStartedAt

                if (silenceElapsed >= TRAILING_SILENCE_MS || utteranceElapsed >= MAX_UTTERANCE_MS) {
                    val capturedPcm = speechBytes.toByteArray()
                    val durationMs = utteranceElapsed
                    speechActive = false
                    speechBytes.reset()
                    preRoll.clear()

                    if (capturedPcm.size >= SAMPLE_RATE / 3) { // >= ~160ms audio
                        val wavBytes = wrapPcmAsWav(capturedPcm, SAMPLE_RATE, 1, 16)
                        val wavBase64 = Base64.encodeToString(wavBytes, Base64.NO_WRAP)
                        listener?.onUtteranceReady(wavBase64, durationMs, currentSessionId)
                    }

                    if (sessionRunning.get() && !sessionPaused.get() && !ttsShielded.get()) {
                        notifyState("listening", null)
                    }
                }
            }

            if (now - lastLevelEmitAt >= 65) {
                lastLevelEmitAt = now
                listener?.onAudioLevel(uiLevel, speechActive)
            }
        }
    }

    private fun stopContinuousCapture(reason: String) {
        val wasRunning = sessionRunning.getAndSet(false)
        sessionPaused.set(false)
        ttsShielded.set(false)

        try {
            captureThread?.join(350)
        } catch (_: InterruptedException) {
        }
        captureThread = null

        audioRecord?.let { rec ->
            try {
                if (rec.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
                    rec.stop()
                }
            } catch (_: Throwable) {
            }
            try {
                rec.release()
            } catch (_: Throwable) {
            }
        }
        audioRecord = null
        releaseAudioEffects()
        abandonFocus()

        currentAudioSessionId = 0
        aecActive = false
        nsActive = false

        if (wasRunning && reason != "error") {
            notifyState("inactive", reason)
        }
        currentSessionId = null

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
        } catch (_: Throwable) {
        }
        stopSelf()
    }

    private fun releaseAudioEffects() {
        try {
            echoCanceler?.release()
        } catch (_: Throwable) {
        }
        echoCanceler = null
        try {
            noiseSuppressor?.release()
        } catch (_: Throwable) {
        }
        noiseSuppressor = null
        try {
            agc?.release()
        } catch (_: Throwable) {
        }
        agc = null
    }

    private fun requestFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .setOnAudioFocusChangeListener(focusListener)
                .build()
            focusRequest = req
            am.requestAudioFocus(req)
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(
                focusListener,
                AudioManager.STREAM_VOICE_CALL,
                AudioManager.AUDIOFOCUS_GAIN
            )
        }
    }

    private fun abandonFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest?.let { am.abandonAudioFocusRequest(it) }
            focusRequest = null
        } else {
            @Suppress("DEPRECATION")
            am.abandonAudioFocus(focusListener)
        }
    }

    private fun notifyState(state: String, detail: String?) {
        listener?.onStateChanged(
            state = state,
            sessionId = currentSessionId,
            audioSessionId = currentAudioSessionId,
            createCount = audioRecordCreateCount,
            aecEnabled = aecActive,
            nsEnabled = nsActive,
            detail = detail
        )
    }

    private fun wrapPcmAsWav(pcm: ByteArray, sampleRate: Int, channels: Int, bitsPerSample: Int): ByteArray {
        val byteRate = sampleRate * channels * bitsPerSample / 8
        val blockAlign = channels * bitsPerSample / 8
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
            put("RIFF".toByteArray(Charsets.US_ASCII))
            putInt(36 + pcm.size)
            put("WAVE".toByteArray(Charsets.US_ASCII))
            put("fmt ".toByteArray(Charsets.US_ASCII))
            putInt(16)
            putShort(1.toShort())
            putShort(channels.toShort())
            putInt(sampleRate)
            putInt(byteRate)
            putShort(blockAlign.toShort())
            putShort(bitsPerSample.toShort())
            put("data".toByteArray(Charsets.US_ASCII))
            putInt(pcm.size)
        }.array()
        return header + pcm
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                "SARA Continuous Microphone",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Persistent indicator while SARA microphone listening session is active"
                setShowBadge(false)
            }
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(statusText: String, paused: Boolean): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, SaraContinuousMicService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val pauseResumeIntent = Intent(this, SaraContinuousMicService::class.java).apply {
            action = if (paused) ACTION_RESUME else ACTION_PAUSE
        }
        val pauseResumePending = PendingIntent.getService(
            this,
            2,
            pauseResumeIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("SARA AI Microphone Active")
            .setContentText(statusText)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openPending)
            .addAction(
                0,
                if (paused) "Resume" else "Pause",
                pauseResumePending
            )
            .addAction(
                0,
                "Stop Listening",
                stopPending
            )
            .build()
    }

    private fun updateNotification(statusText: String) {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(
                NOTIFICATION_ID,
                buildNotification(statusText, paused = sessionPaused.get())
            )
        } catch (_: Throwable) {
        }
    }
}
