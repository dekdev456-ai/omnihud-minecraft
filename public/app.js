const STORAGE_KEY = "omnihud_yt_playlist_v1";

function extractVideoId(input) {
  if (!input) return null;
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

function defaultPlaylist() {
  return [
    { title: "Cartoon, Jéja - On & On (NCS)", url: "https://www.youtube.com/watch?v=K4DyBUG242c" },
    { title: "Alan Walker - Fade (NCS)", url: "https://www.youtube.com/watch?v=bM7SZ5SBzyY" }
  ];
}

function loadPlaylist() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return defaultPlaylist();
}

function savePlaylist(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

let ytPlayer = null;
let pendingVideoId = "K4DyBUG242c";

window.onYouTubeIframeAPIReady = function () {
  ytPlayer = new YT.Player("ytPlayerContainer", {
    width: "100%",
    height: "100%",
    videoId: pendingVideoId,
    playerVars: {
      playsinline: 1,
      rel: 0
    }
  });
};

async function playYouTubeUrl(url) {
  const id = extractVideoId(url);
  const statusEl = document.getElementById("ytStatus");
  if (!id) {
    statusEl.textContent = "ลิงก์ YouTube ไม่ถูกต้อง กรุณาวางลิงก์เต็มหรือรหัส 11 ตัว";
    return;
  }
  statusEl.textContent = "กำลังโหลดข้อมูลเพลง...";
  try {
    const r = await fetch(`/api/yt-info?v=${encodeURIComponent(id)}`);
    if (r.ok) {
      const data = await r.json();
      if (data.title) {
        statusEl.textContent = `🎵 กำลังเล่นเต็มเพลง: ${data.title}`;
        if ("mediaSession" in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: data.title,
            artist: data.author || "OmniHUD Studio",
            artwork: [{ src: data.thumbnail, sizes: "480x360", type: "image/jpeg" }]
          });
        }
      }
    }
  } catch {
    statusEl.textContent = `🎵 กำลังเล่น: ${id}`;
  }

  if (ytPlayer && typeof ytPlayer.loadVideoById === "function") {
    ytPlayer.loadVideoById(id);
  } else {
    pendingVideoId = id;
  }
}

function renderPlaylist() {
  const list = loadPlaylist();
  const box = document.getElementById("ytPlaylist");
  box.innerHTML = "";
  list.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "track-item";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = `🎵 ${item.title}`;

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "6px";

    const playBtn = document.createElement("button");
    playBtn.className = "btn gold";
    playBtn.style.padding = "5px 10px";
    playBtn.textContent = "▶ เล่น";
    playBtn.onclick = () => {
      document.getElementById("ytUrlInput").value = item.url;
      playYouTubeUrl(item.url);
    };

    const delBtn = document.createElement("button");
    delBtn.className = "btn";
    delBtn.style.padding = "5px 10px";
    delBtn.textContent = "✕";
    delBtn.onclick = () => {
      const next = loadPlaylist();
      next.splice(idx, 1);
      savePlaylist(next);
      renderPlaylist();
    };

    actions.appendChild(playBtn);
    actions.appendChild(delBtn);
    row.appendChild(titleSpan);
    row.appendChild(actions);
    box.appendChild(row);
  });
}

document.getElementById("ytPlayBtn").addEventListener("click", () => {
  const url = document.getElementById("ytUrlInput").value.trim() || loadPlaylist()[0]?.url || "";
  playYouTubeUrl(url);
});

document.getElementById("ytSaveBtn").addEventListener("click", async () => {
  const url = document.getElementById("ytUrlInput").value.trim();
  const id = extractVideoId(url);
  if (!id) {
    document.getElementById("ytStatus").textContent = "กรุณาวางลิงก์ YouTube ที่ถูกต้องก่อนบันทึก";
    return;
  }
  let title = `YouTube (${id})`;
  try {
    const r = await fetch(`/api/yt-info?v=${encodeURIComponent(id)}`);
    if (r.ok) {
      const data = await r.json();
      if (data.title) title = data.title;
    }
  } catch {}
  const list = loadPlaylist();
  list.unshift({ title, url });
  savePlaylist(list.slice(0, 10));
  renderPlaylist();
});

// Pure-JS STORE ZIP Builder for Custom Bedrock Music .mcpack
function buildStoreZip(entries) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = (u8) => {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const e of entries) {
    const nameBytes = enc.encode(e.name.replace(/\\/g, "/"));
    const data = e.data instanceof Uint8Array ? e.data : enc.encode(e.data);
    const crc = crc32(data);

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, nameBytes.length, true);
    locals.push(new Uint8Array(lh.buffer), nameBytes, data);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameBytes.length, true);
    ch.setUint32(42, offset, true);
    centrals.push(new Uint8Array(ch.buffer), nameBytes);

    offset += 30 + nameBytes.length + data.length;
  }

  const centralSize = centrals.reduce((a, b) => a + b.length, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, entries.length, true);
  eocd.setUint16(10, entries.length, true);
  eocd.setUint32(12, centralSize, true);
  eocd.setUint32(16, offset, true);

  return new Blob([...locals, ...centrals, new Uint8Array(eocd.buffer)], { type: "application/octet-stream" });
}

document.getElementById("buildMusicPackBtn").addEventListener("click", async () => {
  const fileInput = document.getElementById("audioFileInput");
  const st = document.getElementById("packBuilderStatus");
  const file = fileInput.files && fileInput.files[0];
  if (!file) {
    st.textContent = "กรุณาเลือกไฟล์เสียง (.ogg / .mp3 / .wav) ก่อนครับ";
    return;
  }
  st.textContent = "กำลังสร้าง OmniHUD-CustomMusic.mcpack ...";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const manifest = {
    format_version: 2,
    header: {
      name: `OmniHUD Custom Music - ${file.name}`,
      description: "Full-song custom music pack for OmniHUD Bedrock (omnihud.music.track1)",
      uuid: crypto.randomUUID(),
      version: [1, 0, 0],
      min_engine_version: [1, 20, 0]
    },
    modules: [
      { type: "resources", uuid: crypto.randomUUID(), version: [1, 0, 0] }
    ]
  };
  const soundDefs = {
    format_version: "1.14.0",
    sound_definitions: {
      "omnihud.music.track1": {
        category: "music",
        sounds: [{ name: "sounds/omnihud/track1", stream: true, volume: 1.0 }]
      }
    }
  };
  const blob = buildStoreZip([
    { name: "manifest.json", data: JSON.stringify(manifest, null, 2) },
    { name: "sounds/sound_definitions.json", data: JSON.stringify(soundDefs, null, 2) },
    { name: "sounds/omnihud/track1.ogg", data: bytes }
  ]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "OmniHUD-CustomMusic.mcpack";
  a.click();
  st.textContent = "✅ สร้าง OmniHUD-CustomMusic.mcpack สำเร็จแล้ว! เปิดไฟล์เพื่อนำเข้า Minecraft Bedrock และวางไว้บนสุดของ Resource Packs";
});

renderPlaylist();
