package com.omnihud.audio;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class YouTubeStreamResolver {
    public static final String IOS_USER_AGENT =
        "com.google.ios.youtube/20.03.02 (iPhone16,2; U; CPU iPhone OS 18_2_1 like Mac OS X;)";

    private static final Pattern VIDEO_ID_PATTERN = Pattern.compile(
        "(?:v=|youtu\\.be/|shorts/|embed/|live/)([A-Za-z0-9_-]{11})"
    );
    private static final Pattern RAW_ID_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{11}$");

    private static final HttpClient HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(12))
        .followRedirects(HttpClient.Redirect.NORMAL)
        .build();

    private YouTubeStreamResolver() {}

    public record StreamInfo(
        String videoId,
        String title,
        String author,
        int durationSeconds,
        String audioUrl,
        long contentLength,
        String userAgent
    ) {}

    public static String extractVideoId(String input) {
        if (input == null) return null;
        String trimmed = input.trim();
        if (RAW_ID_PATTERN.matcher(trimmed).matches()) {
            return trimmed;
        }
        Matcher m = VIDEO_ID_PATTERN.matcher(trimmed);
        if (m.find()) {
            return m.group(1);
        }
        return null;
    }

    public static StreamInfo resolve(String urlOrId, String fallbackApiBase) throws Exception {
        String videoId = extractVideoId(urlOrId);
        if (videoId == null) {
            throw new IllegalArgumentException("ลิงก์ YouTube ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง");
        }

        try {
            StreamInfo primary = resolveViaInnerTubeIos(videoId);
            if (primary != null && primary.audioUrl() != null && !primary.audioUrl().isBlank()) {
                return primary;
            }
        } catch (Exception ignored) {
            // Fall through to Vercel fallback API if configured
        }

        if (fallbackApiBase != null && !fallbackApiBase.isBlank()) {
            StreamInfo fallback = resolveViaFallbackApi(videoId, fallbackApiBase);
            if (fallback != null && fallback.audioUrl() != null && !fallback.audioUrl().isBlank()) {
                return fallback;
            }
        }

        throw new IllegalStateException("ไม่สามารถดึงสตรีมเสียงจาก YouTube ได้ (วิดีโออาจติดลิขสิทธิ์หรือจำกัดอายุ)");
    }

    private static StreamInfo resolveViaInnerTubeIos(String videoId) throws Exception {
        String payload = """
            {
              "videoId": "%s",
              "context": {
                "client": {
                  "clientName": "IOS",
                  "clientVersion": "20.03.02",
                  "deviceMake": "Apple",
                  "deviceModel": "iPhone16,2",
                  "osName": "iPhone",
                  "osVersion": "18.2.1.22C161",
                  "hl": "en",
                  "gl": "US"
                }
              }
            }
            """.formatted(videoId);

        HttpRequest req = HttpRequest.newBuilder()
            .uri(URI.create("https://www.youtube.com/youtubei/v1/player?prettyPrint=false"))
            .timeout(Duration.ofSeconds(15))
            .header("Content-Type", "application/json")
            .header("User-Agent", IOS_USER_AGENT)
            .POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
            .build();

        HttpResponse<String> resp = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("HTTP " + resp.statusCode());
        }

        JsonObject root = JsonParser.parseString(resp.body()).getAsJsonObject();
        JsonObject details = root.has("videoDetails") && root.get("videoDetails").isJsonObject()
            ? root.getAsJsonObject("videoDetails") : new JsonObject();
        String title = getString(details, "title", "YouTube Track (" + videoId + ")");
        String author = getString(details, "author", "YouTube");
        int durationSec = parseInt(getString(details, "lengthSeconds", "0"), 0);

        JsonObject streaming = root.has("streamingData") && root.get("streamingData").isJsonObject()
            ? root.getAsJsonObject("streamingData") : null;
        if (streaming == null) return null;

        JsonObject chosen = pickAudioFormat(streaming);
        if (chosen == null) return null;

        String url = getString(chosen, "url", null);
        long contentLength = parseLong(getString(chosen, "contentLength", "-1"), -1L);
        return new StreamInfo(videoId, title, author, durationSec, url, contentLength, IOS_USER_AGENT);
    }

    private static StreamInfo resolveViaFallbackApi(String videoId, String apiBase) throws Exception {
        String base = apiBase.endsWith("/") ? apiBase.substring(0, apiBase.length() - 1) : apiBase;
        String url = base + "/api/yt-info?v=" + URLEncoder.encode(videoId, StandardCharsets.UTF_8);
        HttpRequest req = HttpRequest.newBuilder()
            .uri(URI.create(url))
            .timeout(Duration.ofSeconds(15))
            .header("Accept", "application/json")
            .GET()
            .build();
        HttpResponse<String> resp = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) return null;

        JsonObject root = JsonParser.parseString(resp.body()).getAsJsonObject();
        String audioUrl = getString(root, "audioUrl", null);
        if (audioUrl == null || audioUrl.isBlank()) return null;

        return new StreamInfo(
            videoId,
            getString(root, "title", "YouTube Track"),
            getString(root, "author", "YouTube"),
            root.has("durationSeconds") ? root.get("durationSeconds").getAsInt() : 0,
            audioUrl,
            root.has("contentLength") ? root.get("contentLength").getAsLong() : -1L,
            getString(root, "userAgent", IOS_USER_AGENT)
        );
    }

    private static JsonObject pickAudioFormat(JsonObject streaming) {
        JsonObject fallback139 = null;
        JsonObject fallbackAny = null;
        if (streaming.has("adaptiveFormats") && streaming.get("adaptiveFormats").isJsonArray()) {
            JsonArray arr = streaming.getAsJsonArray("adaptiveFormats");
            for (JsonElement el : arr) {
                if (!el.isJsonObject()) continue;
                JsonObject fmt = el.getAsJsonObject();
                String url = getString(fmt, "url", null);
                String mime = getString(fmt, "mimeType", "");
                int itag = fmt.has("itag") ? fmt.get("itag").getAsInt() : -1;
                if (url == null || url.isBlank()) continue;
                if (itag == 140) return fmt;
                if (itag == 139 && fallback139 == null) fallback139 = fmt;
                if (mime.startsWith("audio/mp4") && fallbackAny == null) fallbackAny = fmt;
            }
        }
        return fallback139 != null ? fallback139 : fallbackAny;
    }

    private static String getString(JsonObject obj, String key, String def) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) return def;
        return obj.get(key).getAsString();
    }

    private static int parseInt(String s, int def) {
        try { return Integer.parseInt(s); } catch (Exception e) { return def; }
    }

    private static long parseLong(String s, long def) {
        try { return Long.parseLong(s); } catch (Exception e) { return def; }
    }
}
