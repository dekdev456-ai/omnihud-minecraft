package com.omnihud.audio;

import org.lwjgl.openal.AL10;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayDeque;
import java.util.Deque;

public final class YouTubeAudioPlayer {
    public enum PlayState {
        IDLE,
        LOADING,
        PLAYING,
        PAUSED,
        ERROR
    }

    private static final YouTubeAudioPlayer INSTANCE = new YouTubeAudioPlayer();
    private static final int PCM_BATCH_BYTES = 8192;
    private static final int MAX_QUEUED_BUFFERS = 28;

    private volatile PlayState state = PlayState.IDLE;
    private volatile String currentTitle = "";
    private volatile String currentUrl = "";
    private volatile int durationSeconds = 0;
    private volatile float playedSeconds = 0.0f;
    private volatile float volume = 0.85f;
    private volatile boolean loop = false;
    private volatile String statusMessage = "พร้อมเปิดเพลง YouTube เต็มเพลง";
    private volatile String fallbackApiBase = "https://omnihud-minecraft.vercel.app";

    private volatile boolean stopRequested = false;
    private volatile int activeSource = 0;
    private Thread playThread;

    private YouTubeAudioPlayer() {}

    public static YouTubeAudioPlayer get() {
        return INSTANCE;
    }

    public PlayState getState() { return state; }
    public String getCurrentTitle() { return currentTitle; }
    public String getCurrentUrl() { return currentUrl; }
    public int getDurationSeconds() { return durationSeconds; }
    public float getPlayedSeconds() { return playedSeconds; }
    public float getVolume() { return volume; }
    public boolean isLoop() { return loop; }
    public String getStatusMessage() { return statusMessage; }

    public void setFallbackApiBase(String base) {
        if (base != null && !base.isBlank()) this.fallbackApiBase = base;
    }

    public void setLoop(boolean loop) {
        this.loop = loop;
    }

    public void setVolume(float vol) {
        this.volume = Math.max(0.0f, Math.min(1.5f, vol));
        int src = this.activeSource;
        if (src != 0) {
            try {
                AL10.alSourcef(src, AL10.AL_GAIN, this.volume);
            } catch (Throwable ignored) {}
        }
    }

    public synchronized void playUrl(String url, String optionalTitle) {
        stopInternal();
        this.stopRequested = false;
        this.currentUrl = url == null ? "" : url.trim();
        this.currentTitle = (optionalTitle != null && !optionalTitle.isBlank()) ? optionalTitle : "กำลังโหลดเพลงจาก YouTube...";
        this.durationSeconds = 0;
        this.playedSeconds = 0.0f;
        this.state = PlayState.LOADING;
        this.statusMessage = "กำลังดึงข้อมูลเพลง...";

        Thread t = new Thread(() -> runPlaybackLoop(this.currentUrl), "OmniHUD-YouTubeAudio");
        t.setDaemon(true);
        this.playThread = t;
        t.start();
    }

    public synchronized void togglePause() {
        int src = this.activeSource;
        if (src == 0) return;
        if (this.state == PlayState.PLAYING) {
            this.state = PlayState.PAUSED;
            this.statusMessage = "พักเพลงชั่วคราว";
            try { AL10.alSourcePause(src); } catch (Throwable ignored) {}
        } else if (this.state == PlayState.PAUSED) {
            this.state = PlayState.PLAYING;
            this.statusMessage = "กำลังเล่นเต็มเพลง";
            try { AL10.alSourcePlay(src); } catch (Throwable ignored) {}
        }
    }

    public synchronized void stop() {
        stopInternal();
        this.state = PlayState.IDLE;
        this.playedSeconds = 0.0f;
        this.statusMessage = "หยุดเล่นเพลงแล้ว";
    }

    private void stopInternal() {
        this.stopRequested = true;
        Thread t = this.playThread;
        if (t != null && t.isAlive()) {
            t.interrupt();
        }
    }

    private void runPlaybackLoop(String url) {
        int source = 0;
        Deque<Integer> queuedBuffers = new ArrayDeque<>();
        try {
            YouTubeStreamResolver.StreamInfo info = YouTubeStreamResolver.resolve(url, fallbackApiBase);
            if (stopRequested) return;

            this.currentTitle = info.title();
            this.durationSeconds = info.durationSeconds();

            do {
                if (stopRequested) break;
                this.playedSeconds = 0.0f;
                this.state = PlayState.PLAYING;
                this.statusMessage = "กำลังเล่นเต็มเพลง";

                if (source == 0) {
                    source = AL10.alGenSources();
                    this.activeSource = source;
                    AL10.alSourcei(source, AL10.AL_SOURCE_RELATIVE, AL10.AL_TRUE);
                    AL10.alSource3f(source, AL10.AL_POSITION, 0.0f, 0.0f, 0.0f);
                    AL10.alSourcef(source, AL10.AL_GAIN, this.volume);
                }

                final int alSource = source;
                final ByteArrayOutputStream accumulator = new ByteArrayOutputStream(PCM_BATCH_BYTES * 2);
                final int[] sampleRateRef = {44100};
                final int[] channelsRef = {2};

                try (var stream = new Fmp4AacDemuxer.ChunkedRangeInputStream(
                    info.audioUrl(), info.userAgent(), info.contentLength(), () -> !stopRequested
                )) {
                    Fmp4AacDemuxer.demuxAndDecode(stream, () -> !stopRequested, (pcm, sr, ch) -> {
                        sampleRateRef[0] = sr;
                        channelsRef[0] = ch;
                        accumulator.write(pcm, 0, pcm.length);
                        if (accumulator.size() >= PCM_BATCH_BYTES) {
                            byte[] batch = accumulator.toByteArray();
                            accumulator.reset();
                            queueOpenAlBuffer(alSource, queuedBuffers, batch, sr, ch);
                        }
                    });
                }

                if (!stopRequested && accumulator.size() > 0) {
                    queueOpenAlBuffer(alSource, queuedBuffers, accumulator.toByteArray(), sampleRateRef[0], channelsRef[0]);
                }

                // Wait until remaining queued OpenAL buffers finish playing
                while (!stopRequested && !queuedBuffers.isEmpty()) {
                    reclaimProcessedBuffers(alSource, queuedBuffers);
                    if (this.state == PlayState.PAUSED) {
                        Thread.sleep(60);
                        continue;
                    }
                    int srcState = AL10.alGetSourcei(alSource, AL10.AL_SOURCE_STATE);
                    if (srcState != AL10.AL_PLAYING && queuedBuffers.isEmpty()) {
                        break;
                    }
                    if (srcState == AL10.AL_STOPPED && !queuedBuffers.isEmpty()) {
                        AL10.alSourcePlay(alSource);
                    }
                    Thread.sleep(50);
                }
            } while (!stopRequested && this.loop);

            if (!stopRequested) {
                this.state = PlayState.IDLE;
                this.statusMessage = "เล่นจบเพลงแล้ว";
            }
        } catch (Exception ex) {
            if (!stopRequested) {
                this.state = PlayState.ERROR;
                this.statusMessage = "เล่นไม่ได้: " + (ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName());
            }
        } finally {
            this.activeSource = 0;
            cleanupOpenAl(source, queuedBuffers);
        }
    }

    private void queueOpenAlBuffer(int source, Deque<Integer> queuedBuffers, byte[] pcm, int sampleRate, int channels) {
        while (!stopRequested) {
            if (this.state == PlayState.PAUSED) {
                try { Thread.sleep(60); } catch (InterruptedException e) { return; }
                continue;
            }
            reclaimProcessedBuffers(source, queuedBuffers);
            if (queuedBuffers.size() < MAX_QUEUED_BUFFERS) break;
            try { Thread.sleep(25); } catch (InterruptedException e) { return; }
        }
        if (stopRequested) return;

        int format = channels == 1 ? AL10.AL_FORMAT_MONO16 : AL10.AL_FORMAT_STEREO16;
        ByteBuffer direct = ByteBuffer.allocateDirect(pcm.length).order(ByteOrder.nativeOrder());
        direct.put(pcm).flip();

        int bufId = AL10.alGenBuffers();
        AL10.alBufferData(bufId, format, direct, sampleRate);
        AL10.alSourceQueueBuffers(source, bufId);
        queuedBuffers.addLast(bufId);

        float secDelta = pcm.length / (float) (Math.max(1, sampleRate) * Math.max(1, channels) * 2);
        this.playedSeconds += secDelta;

        AL10.alSourcef(source, AL10.AL_GAIN, this.volume);
        int srcState = AL10.alGetSourcei(source, AL10.AL_SOURCE_STATE);
        if (srcState != AL10.AL_PLAYING && this.state == PlayState.PLAYING) {
            AL10.alSourcePlay(source);
        }
    }

    private void reclaimProcessedBuffers(int source, Deque<Integer> queuedBuffers) {
        int processed = AL10.alGetSourcei(source, AL10.AL_BUFFERS_PROCESSED);
        while (processed-- > 0) {
            int bufId = AL10.alSourceUnqueueBuffers(source);
            queuedBuffers.remove(bufId);
            AL10.alDeleteBuffers(bufId);
        }
    }

    private void cleanupOpenAl(int source, Deque<Integer> queuedBuffers) {
        if (source == 0) return;
        try {
            AL10.alSourceStop(source);
            int queued = AL10.alGetSourcei(source, AL10.AL_BUFFERS_QUEUED);
            while (queued-- > 0) {
                int buf = AL10.alSourceUnqueueBuffers(source);
                AL10.alDeleteBuffers(buf);
            }
            for (int leftover : queuedBuffers) {
                try { AL10.alDeleteBuffers(leftover); } catch (Throwable ignored) {}
            }
            AL10.alDeleteSources(source);
        } catch (Throwable ignored) {}
    }
}
