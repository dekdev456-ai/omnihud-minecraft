package com.omnihud.audio;

import net.sourceforge.jaad.aac.Decoder;
import net.sourceforge.jaad.aac.SampleBuffer;

import java.io.ByteArrayInputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BooleanSupplier;

public final class Fmp4AacDemuxer {
    private static final int CHUNK_SIZE = 512 * 1024;
    private static final HttpClient HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(15))
        .followRedirects(HttpClient.Redirect.NORMAL)
        .build();

    private Fmp4AacDemuxer() {}

    @FunctionalInterface
    public interface PcmConsumer {
        void onPcm(byte[] pcmBytes, int sampleRate, int channels);
    }

    public static final class ChunkedRangeInputStream extends InputStream {
        private final String url;
        private final String userAgent;
        private final long totalLength;
        private final BooleanSupplier keepRunning;
        private long pos = 0;
        private byte[] currentBuf = new byte[0];
        private int bufIdx = 0;
        private boolean eof = false;

        public ChunkedRangeInputStream(String url, String userAgent, long totalLength, BooleanSupplier keepRunning) {
            this.url = url;
            this.userAgent = userAgent;
            this.totalLength = totalLength;
            this.keepRunning = keepRunning;
        }

        @Override
        public int read() throws IOException {
            byte[] one = new byte[1];
            int n = read(one, 0, 1);
            return n == -1 ? -1 : (one[0] & 0xFF);
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (!keepRunning.getAsBoolean() || eof) return -1;
            if (bufIdx >= currentBuf.length) {
                fetchNextChunk();
                if (eof || currentBuf.length == 0) return -1;
            }
            int avail = currentBuf.length - bufIdx;
            int toCopy = Math.min(len, avail);
            System.arraycopy(currentBuf, bufIdx, b, off, toCopy);
            bufIdx += toCopy;
            return toCopy;
        }

        private void fetchNextChunk() throws IOException {
            if (!keepRunning.getAsBoolean()) {
                eof = true;
                return;
            }
            if (totalLength > 0 && pos >= totalLength) {
                eof = true;
                return;
            }
            long end = totalLength > 0 ? Math.min(totalLength - 1, pos + CHUNK_SIZE - 1) : (pos + CHUNK_SIZE - 1);
            IOException lastErr = null;
            for (int attempt = 0; attempt < 3; attempt++) {
                try {
                    HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(url))
                        .timeout(Duration.ofSeconds(20))
                        .header("User-Agent", userAgent)
                        .header("Range", "bytes=" + pos + "-" + end)
                        .GET()
                        .build();
                    HttpResponse<byte[]> resp = HTTP.send(req, HttpResponse.BodyHandlers.ofByteArray());
                    int status = resp.statusCode();
                    if (status == 416) {
                        eof = true;
                        return;
                    }
                    if (status != 206 && status != 200) {
                        throw new IOException("HTTP " + status + " fetching audio chunk");
                    }
                    currentBuf = resp.body();
                    bufIdx = 0;
                    if (currentBuf.length == 0) {
                        eof = true;
                        return;
                    }
                    pos += currentBuf.length;
                    if (status == 200) {
                        // Server ignored Range and returned full payload
                        eof = false;
                    }
                    return;
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    eof = true;
                    return;
                } catch (IOException ex) {
                    lastErr = ex;
                }
            }
            throw lastErr != null ? lastErr : new IOException("Failed to read audio stream chunk");
        }
    }

    public static void demuxAndDecode(
        InputStream rawIn,
        BooleanSupplier keepRunning,
        PcmConsumer consumer
    ) throws Exception {
        DataInputStream in = new DataInputStream(rawIn);
        Decoder decoder = null;
        SampleBuffer sampleBuffer = new SampleBuffer();
        sampleBuffer.setBigEndian(false);

        List<Integer> pendingSampleSizes = new ArrayList<>();
        byte[] asc = new byte[]{0x12, 0x10}; // Safe default: AAC-LC 44.1kHz Stereo

        while (keepRunning.getAsBoolean()) {
            long size;
            int headerBytes = 8;
            try {
                size = Integer.toUnsignedLong(in.readInt());
            } catch (EOFException eof) {
                break;
            }
            byte[] typeBytes = new byte[4];
            in.readFully(typeBytes);
            String type = new String(typeBytes, StandardCharsets.US_ASCII);

            if (size == 1) {
                size = in.readLong();
                headerBytes = 16;
            } else if (size == 0) {
                break;
            }

            long payloadSize = size - headerBytes;
            if (payloadSize < 0) break;

            switch (type) {
                case "moov" -> {
                    byte[] moov = readExact(in, (int) payloadSize);
                    byte[] foundAsc = findAudioSpecificConfig(moov, 0, moov.length);
                    if (foundAsc != null && foundAsc.length >= 2) {
                        asc = foundAsc;
                    }
                    decoder = new Decoder(asc);
                }
                case "moof" -> {
                    byte[] moof = readExact(in, (int) payloadSize);
                    pendingSampleSizes.clear();
                    parseMoof(moof, 0, moof.length, pendingSampleSizes);
                }
                case "mdat" -> {
                    if (decoder == null) {
                        decoder = new Decoder(asc);
                    }
                    long consumed = 0;
                    for (int sampleSize : pendingSampleSizes) {
                        if (!keepRunning.getAsBoolean()) return;
                        if (consumed + sampleSize > payloadSize || sampleSize <= 0) break;
                        byte[] frame = readExact(in, sampleSize);
                        consumed += sampleSize;
                        try {
                            decoder.decodeFrame(frame, sampleBuffer);
                            byte[] pcm = sampleBuffer.getData();
                            if (pcm != null && pcm.length > 0) {
                                consumer.onPcm(pcm, sampleBuffer.getSampleRate(), sampleBuffer.getChannels());
                            }
                        } catch (Exception ignoredFrame) {
                            // Skip occasional damaged AAC frame gracefully
                        }
                    }
                    pendingSampleSizes.clear();
                    long rem = payloadSize - consumed;
                    if (rem > 0) skipFully(in, rem);
                }
                default -> skipFully(in, payloadSize);
            }
        }
    }

    private static byte[] findAudioSpecificConfig(byte[] buf, int start, int end) {
        int off = start;
        while (off + 8 <= end) {
            long sz = Integer.toUnsignedLong(readInt(buf, off));
            if (sz < 8 || off + sz > end) break;
            String type = new String(buf, off + 4, 4, StandardCharsets.US_ASCII);
            int childStart = off + 8;
            int childEnd = (int) (off + sz);

            if (type.equals("esds")) {
                byte[] asc = parseEsds(buf, childStart, childEnd);
                if (asc != null) return asc;
            } else if (type.equals("trak") || type.equals("mdia") || type.equals("minf")
                || type.equals("stbl") || type.equals("edts")) {
                byte[] res = findAudioSpecificConfig(buf, childStart, childEnd);
                if (res != null) return res;
            } else if (type.equals("stsd")) {
                // stsd has 4-byte version/flags + 4-byte entry count before child SampleEntry boxes
                if (childStart + 8 < childEnd) {
                    byte[] res = findAudioSpecificConfig(buf, childStart + 8, childEnd);
                    if (res != null) return res;
                }
            } else if (type.equals("mp4a")) {
                // AudioSampleEntry has 28 bytes header before child boxes (esds)
                if (childStart + 28 < childEnd) {
                    byte[] res = findAudioSpecificConfig(buf, childStart + 28, childEnd);
                    if (res != null) return res;
                }
            }
            off = childEnd;
        }
        return null;
    }

    private static byte[] parseEsds(byte[] buf, int start, int end) {
        // Skip 4-byte version/flags; search for tag 0x05 (DecoderSpecificInfo) inside ES_Descriptor
        int i = start + 4;
        while (i + 2 < end) {
            int tag = buf[i++] & 0xFF;
            int len = 0;
            int count = 0;
            while (i < end && count < 4) {
                int b = buf[i++] & 0xFF;
                len = (len << 7) | (b & 0x7F);
                count++;
                if ((b & 0x80) == 0) break;
            }
            if (tag == 0x03) {
                // ES_Descriptor: skip 2-byte ES_ID + 1-byte flags (+ optional fields)
                if (i + 3 >= end) break;
                int flags = buf[i + 2] & 0xFF;
                i += 3;
                if ((flags & 0x80) != 0) i += 2;
                if ((flags & 0x40) != 0 && i < end) i += 1 + (buf[i] & 0xFF);
                if ((flags & 0x20) != 0) i += 2;
            } else if (tag == 0x04) {
                // DecoderConfigDescriptor: 13 bytes fixed header before DecoderSpecificInfo
                i += 13;
            } else if (tag == 0x05) {
                if (len >= 2 && i + len <= end) {
                    byte[] asc = new byte[len];
                    System.arraycopy(buf, i, asc, 0, len);
                    return asc;
                }
                break;
            } else {
                i += len;
            }
        }
        return null;
    }

    private static void parseMoof(byte[] buf, int start, int end, List<Integer> sampleSizes) throws IOException {
        int defaultSampleSize = 0;
        int off = start;
        while (off + 8 <= end) {
            long sz = Integer.toUnsignedLong(readInt(buf, off));
            if (sz < 8 || off + sz > end) break;
            String type = new String(buf, off + 4, 4, StandardCharsets.US_ASCII);
            int childStart = off + 8;
            int childEnd = (int) (off + sz);

            if (type.equals("traf")) {
                parseMoof(buf, childStart, childEnd, sampleSizes);
            } else if (type.equals("tfhd")) {
                DataInputStream dis = new DataInputStream(new ByteArrayInputStream(buf, childStart, childEnd - childStart));
                int flags = dis.readInt() & 0x00FFFFFF;
                dis.readInt(); // trackId
                if ((flags & 0x01) != 0) dis.readLong(); // baseDataOffset
                if ((flags & 0x02) != 0) dis.readInt();  // sampleDescriptionIndex
                if ((flags & 0x08) != 0) dis.readInt();  // defaultSampleDuration
                if ((flags & 0x10) != 0) defaultSampleSize = dis.readInt();
            } else if (type.equals("trun")) {
                DataInputStream dis = new DataInputStream(new ByteArrayInputStream(buf, childStart, childEnd - childStart));
                int flags = dis.readInt() & 0x00FFFFFF;
                int sampleCount = dis.readInt();
                if ((flags & 0x01) != 0) dis.readInt(); // dataOffset
                if ((flags & 0x04) != 0) dis.readInt(); // firstSampleFlags
                for (int s = 0; s < sampleCount; s++) {
                    if ((flags & 0x100) != 0) dis.readInt(); // sampleDuration
                    int szVal = (flags & 0x200) != 0 ? dis.readInt() : defaultSampleSize;
                    if ((flags & 0x400) != 0) dis.readInt(); // sampleFlags
                    if ((flags & 0x800) != 0) dis.readInt(); // sampleCompositionTimeOffset
                    sampleSizes.add(szVal);
                }
            }
            off = childEnd;
        }
    }

    private static int readInt(byte[] buf, int off) {
        return ((buf[off] & 0xFF) << 24)
            | ((buf[off + 1] & 0xFF) << 16)
            | ((buf[off + 2] & 0xFF) << 8)
            | (buf[off + 3] & 0xFF);
    }

    private static byte[] readExact(DataInputStream in, int len) throws IOException {
        byte[] out = new byte[len];
        in.readFully(out);
        return out;
    }

    private static void skipFully(DataInputStream in, long n) throws IOException {
        long rem = n;
        while (rem > 0) {
            long skipped = in.skip(rem);
            if (skipped > 0) {
                rem -= skipped;
            } else {
                if (in.read() == -1) break;
                rem--;
            }
        }
    }
}
