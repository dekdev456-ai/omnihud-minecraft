const IOS_UA = "com.google.ios.youtube/20.03.02 (iPhone16,2; U; CPU iPhone OS 18_2_1 like Mac OS X;)";

function extractVideoId(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const raw = req.query.v || req.query.url || "";
  const videoId = extractVideoId(raw);
  if (!videoId) {
    return res.status(400).json({ ok: false, error: "Invalid YouTube URL or video ID" });
  }

  let title = `YouTube Track (${videoId})`;
  let author = "YouTube";
  let durationSeconds = 0;
  let audioUrl = null;
  let contentLength = -1;

  try {
    const oembedRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
    if (oembedRes.ok) {
      const o = await oembedRes.json();
      if (o.title) title = o.title;
      if (o.author_name) author = o.author_name;
    }
  } catch {}

  try {
    const ytRes = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": IOS_UA
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: "IOS",
            clientVersion: "20.03.02",
            deviceMake: "Apple",
            deviceModel: "iPhone16,2",
            osName: "iPhone",
            osVersion: "18.2.1.22C161",
            hl: "en",
            gl: "US"
          }
        }
      })
    });
    if (ytRes.ok) {
      const data = await ytRes.json();
      if (data?.videoDetails?.title) title = data.videoDetails.title;
      if (data?.videoDetails?.author) author = data.videoDetails.author;
      if (data?.videoDetails?.lengthSeconds) durationSeconds = parseInt(data.videoDetails.lengthSeconds, 10) || 0;

      const fmts = data?.streamingData?.adaptiveFormats || [];
      const chosen =
        fmts.find((f) => f.itag === 140 && f.url) ||
        fmts.find((f) => f.itag === 139 && f.url) ||
        fmts.find((f) => String(f.mimeType || "").startsWith("audio/mp4") && f.url);
      if (chosen) {
        audioUrl = chosen.url;
        contentLength = parseInt(chosen.contentLength || "-1", 10) || -1;
      }
    }
  } catch {}

  return res.status(200).json({
    ok: true,
    videoId,
    title,
    author,
    durationSeconds,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    audioUrl,
    contentLength,
    userAgent: IOS_UA
  });
}
