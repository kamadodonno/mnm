import { useCallback, useEffect, useRef, useState } from "react";
// No React Router required
import { supabase } from "./lib/supabase";
import "./PhotoStudio.css";
import "./PhotoBooth.css";

const FILTERS = [
  ["Original", "none"], ["Warm", "sepia(.25) saturate(1.2)"],
  ["Vintage", "sepia(.55) contrast(1.08)"], ["B&W", "grayscale(1) contrast(1.1)"],
  ["Dreamy", "brightness(1.08) saturate(1.2)"]
];
const wait = (ms) => new Promise(r => setTimeout(r, ms));

export default function PhotoStudio({ session, friends = [], onExit }) {
const [sessionId, setSessionId] = useState(() => {
  const match = window.location.hash.match(/^#\/photobooth\/([^/]+)/);
  return match ? match[1] : null;
});

useEffect(() => {
  const updateSession = () => {
    const match = window.location.hash.match(/^#\/photobooth\/([^/]+)/);
    setSessionId(match ? match[1] : null);
  };

  window.addEventListener("hashchange", updateSession);
  return () => window.removeEventListener("hashchange", updateSession);
}, []);
  const videoRef = useRef(null);
  const localStream = useRef(null);
  const peer = useRef(null);
  const channel = useRef(null);
  const remoteVideo = useRef(null);
  const canvasRef = useRef(null);

  const [room, setRoom] = useState(null);
  const [friendName, setFriendName] = useState("");
  const [mode, setMode] = useState("async");
  const [targetCount, setTargetCount] = useState(4);
  const [candidateCount, setCandidateCount] = useState(6);
  const [paperType, setPaperType] = useState("plain");
  const [paperColour, setPaperColour] = useState("#fff2f8");
  const [patternUrl, setPatternUrl] = useState("");
  const [filter, setFilter] = useState("none");
  const [photos, setPhotos] = useState([]);
  const [selected, setSelected] = useState([]);
  const [countdown, setCountdown] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [liveReady, setLiveReady] = useState(false);
  const [remoteReady, setRemoteReady] = useState(false);
  const [sticker, setSticker] = useState("💗");
  const [caption, setCaption] = useState("");
  const [drawMode, setDrawMode] = useState(false);
  const [customBackground, setCustomBackground] = useState(null);
    const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  const userId = session?.user?.id;

function leavePhotobooth() {
  setShowLeaveConfirm(false);

  // Stop the local camera
  localStream.current?.getTracks().forEach(track => track.stop());
  localStream.current = null;

  // Close the live camera connection
  peer.current?.close();
  peer.current = null;

  // Disconnect the session's realtime channel
  if (channel.current) {
    supabase.removeChannel(channel.current);
    channel.current = null;
  }

  // Return to MNM home
  window.location.hash = "";
  onExit?.();
}

  const loadRoom = useCallback(async () => {
    if (!sessionId || !supabase) return;
    const { data, error } = await supabase.from("mnm_photo_sessions")
      .select("*").eq("id", sessionId).maybeSingle();
    if (error) { setMessage(error.message); return; }
    if (!data) { setMessage("This session was not found or you are not invited."); return; }
    const { data: member } = await supabase.rpc("mnm_is_photo_member", { p_session: sessionId });
    if (!member) {
      const { error: joinError } = await supabase.rpc("mnm_join_photo_session", { p_session: sessionId });
      if (joinError) { setMessage(joinError.message); return; }
    }
    setRoom(data);
    setMode(data.mode);
    setTargetCount(data.target_count);
    setCandidateCount(data.candidate_count);
    setPaperType(data.paper_type);
    setPaperColour(data.paper_colour);
  }, [sessionId]);


const loadPhotos = useCallback(async () => {
  if (!sessionId) return;

  const { data, error } = await supabase
    .from("mnm_photo_photos")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at");

  if (error) {
    setMessage(`Could not load photos: ${error.message}`);
    return;
  }

  const hydrated = await Promise.all(
    (data || []).map(async (photo) => {
      const { data: signed, error: signedError } = await supabase.storage
        .from("mnm-photo-assets")
        .createSignedUrl(photo.storage_path, 3600);

if (signedError) {
  console.error("Photo URL error:", signedError);
  setMessage(`Could not open photo: ${signedError.message}`);
  return { ...photo, url: null };
}

      return { ...photo, url: signed?.signedUrl || null };
    })
  );

  setPhotos(hydrated);
}, [sessionId]);


  useEffect(() => { loadRoom(); loadPhotos(); }, [loadRoom, loadPhotos]);

  useEffect(() => {
    if (!sessionId) return;
    const ch = supabase.channel(`mnm-photo-${sessionId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "mnm_photo_photos", filter: `session_id=eq.${sessionId}` }, loadPhotos)
      .on("broadcast", { event: "signal" }, async ({ payload }) => {
        if (payload.to && payload.to !== userId) return;
        if (payload.from === userId) return;
        await handleSignal(payload);
      })

.on("broadcast", { event: "capture" }, async ({ payload }) => {
  if (payload.from === userId) return;

  if (payload.at === "SNAP") {
    setCountdown("📸");
    setBusy(true);

    try {
      await takeOne();
      setMessage("Your photo was captured and shared! ♡");
    } catch (error) {
      setMessage(`Photo capture failed: ${error.message}`);
    } finally {
      setCountdown("");
      setBusy(false);
    }
  } else {
    setCountdown(String(payload.at || ""));
  }
})

      .subscribe();
    channel.current = ch;
    return () => { supabase.removeChannel(ch); };
  }, [sessionId, userId, loadPhotos]);

  async function createRoom() {
    setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("mnm_create_photo_session", {
      p_friend_username: friendName || null, p_mode: mode,
      p_target_count: Number(targetCount), p_candidate_count: Number(candidateCount),
      p_paper_type: paperType, p_paper_colour: paperColour
    });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    window.location.hash = `/photobooth/${data}`;
  }

  async function startCamera(videoElement = videoRef.current) {
    if (localStream.current) return localStream.current;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      audio: false
    });
    localStream.current = stream;
    if (videoElement) { videoElement.srcObject = stream; await videoElement.play(); }
    setLiveReady(true);
    return stream;
  }

  useEffect(() => () => {
    localStream.current?.getTracks().forEach(t => t.stop());
    peer.current?.close();
  }, []);

  function sendSignal(payload) {
    channel.current?.send({ type: "broadcast", event: "signal", payload: { ...payload, from: userId } });
  }

  async function handleSignal(payload) {
    if (payload.description) {
      if (!peer.current) await makePeer(false);
      await peer.current.setRemoteDescription(payload.description);
      if (payload.description.type === "offer") {
        const answer = await peer.current.createAnswer();
        await peer.current.setLocalDescription(answer);
        sendSignal({ to: payload.from, description: peer.current.localDescription });
      }
    }
    if (payload.candidate && peer.current) {
      try { await peer.current.addIceCandidate(payload.candidate); } catch (e) { console.warn(e); }
    }
  }

  async function makePeer(initiator) {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" }
        // Add your TURN provider credentials here for reliable cross-network calls.
      ]
    });
    peer.current = pc;
    const stream = await startCamera();
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    pc.ontrack = event => {
      if (remoteVideo.current) {
        remoteVideo.current.srcObject = event.streams[0];
        remoteVideo.current.play().catch(() => {});
        setRemoteReady(true);
      }
    };
    pc.onicecandidate = event => {
      if (event.candidate) sendSignal({ candidate: event.candidate, to: null });
    };
    if (initiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal({ description: pc.localDescription, to: null });
    }
    return pc;
  }

  async function joinLive() {
    try {
      await startCamera();
      const { data: members } = await supabase.from("mnm_photo_session_members")
        .select("user_id").eq("session_id", sessionId);
      const otherHasJoined = (members || []).some(m => m.user_id !== userId);
      await makePeer(!otherHasJoined);
      setMessage("Camera ready. Waiting for your friend to connect if they haven't joined yet.");
    } catch (e) { setMessage(e.message || "Could not start camera."); }
  }

  function captureFrame(video, cssFilter = filter) {
    if (!video || !video.videoWidth) return null;
    const c = document.createElement("canvas");
    c.width = 1280; c.height = 720;
    const ctx = c.getContext("2d");
    ctx.save(); ctx.translate(c.width, 0); ctx.scale(-1, 1);
    ctx.filter = cssFilter; ctx.drawImage(video, 0, 0, c.width, c.height); ctx.restore();
    return c.toDataURL("image/jpeg", .9);
  }


async function saveDataUrl(dataUrl, shot) {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) {
    throw new Error("The camera did not produce a valid image.");
  }

  const blob = await (await fetch(dataUrl)).blob();

  if (!blob.size) {
    throw new Error("The captured image is empty.");
  }

  const path = `${userId}/${sessionId}/${crypto.randomUUID()}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from("mnm-photo-assets")
    .upload(path, blob, { contentType: "image/jpeg" });

  if (uploadError) throw uploadError;

  const { error } = await supabase.from("mnm_photo_photos").insert({
    session_id: sessionId,
    user_id: userId,
    storage_path: path,
    shot_number: shot
  });

  if (error) {
    await supabase.storage.from("mnm-photo-assets").remove([path]);
    throw error;
  }
}



async function takeOne() {
  const video = videoRef.current;

  if (!video) {
    throw new Error("Camera preview is not available.");
  }

  if (!localStream.current) {
    await startCamera(video);
  }

  if (video.readyState < 2 || !video.videoWidth) {
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 4000);

      video.addEventListener("loadeddata", () => {
        clearTimeout(timeout);
        resolve();
      }, { once: true });
    });
  }

  const data = captureFrame(video);

  if (!data) {
    throw new Error("Camera is not ready. Please enable your camera and try again.");
  }

  const nextShot = photos.filter(p => p.user_id === userId).length + 1;

  await saveDataUrl(data, nextShot);
  await loadPhotos();
}


  async function takeSequence() {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      for (let i = 0; i < candidateCount; i++) {
        for (let n = 3; n > 0; n--) { setCountdown(String(n)); await wait(1000); }
        setCountdown("📸");
        await takeOne();
        await wait(500);
      }
    } catch (e) { setMessage(e.message); }
    setCountdown(""); setBusy(false);
  }


async function liveCapture() {
  if (!liveReady || !remoteReady) {
    setMessage("Both cameras must be connected before live capture.");
    return;
  }

  setBusy(true);
  setMessage("");

  try {
    for (let n = 3; n > 0; n--) {
      setCountdown(String(n));

      await channel.current?.send({
        type: "broadcast",
        event: "capture",
        payload: { from: userId, at: String(n) }
      });

      await wait(1000);
    }

    // Tell the other phone to capture its own camera.
    await channel.current?.send({
      type: "broadcast",
      event: "capture",
      payload: { from: userId, at: "SNAP" }
    });

    // Capture this phone's camera too.
    setCountdown("📸");
    await takeOne();

    setMessage("Both phones have been asked to capture! ♡");
  } catch (error) {
    setMessage(`Capture failed: ${error.message}`);
  } finally {
    setCountdown("");
    setBusy(false);
  }
}


  async function uploadPattern(file) {
    if (!file || !sessionId) return;
    const path = `${userId}/${sessionId}/paper-${crypto.randomUUID()}`;
    const { error } = await supabase.storage.from("mnm-photo-assets").upload(path, file);
    if (error) { setMessage(error.message); return; }
    const { data } = await supabase.storage.from("mnm-photo-assets").createSignedUrl(path, 3600);
    setPatternUrl(data?.signedUrl || "");
    setPaperType("custom");
  }

  function toggleSelected(photoId) {
    setSelected(current => {
      if (current.includes(photoId)) return current.filter(id => id !== photoId);
      if (current.length >= targetCount) return current;
      return [...current, photoId];
    });
  }

  async function exportStrip() {
    const chosen = photos.filter(p => selected.includes(p.id));
    if (!chosen.length) { setMessage("Select your favourite photos first."); return; }
    const width = 1000, photoW = 900, photoH = 520, gap = 24, pad = 50, header = 150;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = header + pad + chosen.length * photoH + (chosen.length - 1) * gap + pad;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = paperColour; ctx.fillRect(0, 0, width, canvas.height);
    if (paperType === "pattern") {
      ctx.globalAlpha = .15;
      for (let x=0;x<width;x+=55) for (let y=0;y<canvas.height;y+=55) {
        ctx.fillStyle = "#a94779"; ctx.font = "24px Arial"; ctx.fillText("✦",x,y);
      }
      ctx.globalAlpha = 1;
    }
    if (paperType === "custom" && patternUrl) {
      const bg = new Image(); bg.crossOrigin = "anonymous"; bg.src = patternUrl;
      await new Promise((resolve,reject)=>{bg.onload=resolve;bg.onerror=reject;});
      ctx.drawImage(bg,0,0,width,canvas.height);
    }
    ctx.fillStyle = "#30283b"; ctx.textAlign = "center"; ctx.font = "bold 48px Georgia";
    ctx.fillText(caption || "little moments ♡", width/2, 90);
    for (let i=0;i<chosen.length;i++) {
      const img = new Image(); img.crossOrigin = "anonymous"; img.src = chosen[i].url;
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;});
      const y = header + pad + i*(photoH+gap);
      ctx.drawImage(img,pad,y,photoW,photoH);
    }
    // User-added decoration is represented on the editable overlay canvas.
    if (canvasRef.current) ctx.drawImage(canvasRef.current,0,0,width,canvas.height);
    const link=document.createElement("a"); link.href=canvas.toDataURL("image/jpeg",.95);
    link.download="mnm-shared-photo-strip.jpg"; link.click();
  }

  async function drawOnCanvas(e) {
    if (!drawMode) return;
    const c=canvasRef.current, rect=c.getBoundingClientRect(), ctx=c.getContext("2d");
    const x=(e.clientX-rect.left)*c.width/rect.width, y=(e.clientY-rect.top)*c.height/rect.height;
    ctx.fillStyle="#a94779"; ctx.beginPath(); ctx.arc(x,y,7,0,Math.PI*2); ctx.fill();
  }

  if (!sessionId) return (
    <main className="studio-page">
      <header className="studio-heading">

        <span>MNМ CREATIVE STUDIO</span><h1>Let's make a memory.</h1><p>Invite your friend, choose your print and start snapping.</p></header>
      <section className="studio-panel studio-setup">
        <label>Invite a friend</label>
        <select value={friendName} onChange={e=>setFriendName(e.target.value)}>
          <option value="">Choose an MNM friend</option>
          {friends.map(f=><option key={f.user_id} value={f.username}>{f.display_name || f.username} (@{f.username})</option>)}
        </select>
        <label>Capture mode</label>
        <div className="studio-options">
          <button className={mode==="async"?"chosen":""} onClick={()=>setMode("async")}>📷 Take photos separately</button>
          <button className={mode==="live"?"chosen":""} onClick={()=>setMode("live")}>🎥 Live camera together</button>
        </div>
        <div className="studio-grid">
          <div><label>Final photos</label><input type="number" min="1" max="12" value={targetCount} onChange={e=>{setTargetCount(+e.target.value);setCandidateCount(Math.max(+e.target.value,candidateCount));}} /></div>
          <div><label>Candidate shots</label><input type="number" min={targetCount} max="24" value={candidateCount} onChange={e=>setCandidateCount(+e.target.value)} /></div>
        </div>
        <label>Print paper</label>
        <div className="studio-options">
          {["plain","colour","pattern"].map(p=><button key={p} className={paperType===p?"chosen":""} onClick={()=>setPaperType(p)}>{p==="plain"?"Plain":p==="colour"?"Colourful":"Pattern"}</button>)}
        </div>
        <div className="studio-colours">
          {["#fff7fb","#fce8d8","#e9e2fa","#dff0e7","#222033","#fff0a8"].map(c=><button key={c} style={{background:c}} aria-label={`Paper ${c}`} onClick={()=>{setPaperColour(c);setPaperType("colour");}} />)}
          <input type="color" value={paperColour} onChange={e=>{setPaperColour(e.target.value);setPaperType("colour");}} />
        </div>
        <button className="studio-primary" disabled={busy || !friendName} onClick={createRoom}>{busy?"Creating…":"Create session & invite friend ♡"}</button>
        <p className="studio-note">Only an accepted MNM friend can be invited. Your friend receives the private session link from you.</p>
      </section>
      {message && <p className="studio-message">{message}</p>}
</main>
  );

  return (
    <main className="studio-page">
        <header className="studio-heading">
        <span>PRIVATE PHOTO SESSION</span>
        <h1>Our photo studio</h1>
        <p>Share this room link with your invited friend.</p>

        <div className="studio-header-actions">
            <button
            className="studio-secondary"
            onClick={() => navigator.clipboard.writeText(location.href)}
            >
            Copy session link
            </button>

            <button
            className="studio-exit-btn"
            onClick={() => setShowLeaveConfirm(true)}
            >
            ← Exit Photobooth
            </button>
        </div>
        </header>
      {message && <p className="studio-message">{message}</p>}
      <div className="studio-workspace">
        <section className="studio-panel">
          <h2>{mode==="live"?"Live camera room":"Photo capture"}</h2>
          <div className="studio-cameras">
            <div><video ref={videoRef} autoPlay muted playsInline /><small>Your camera</small></div>
            {mode==="live" && <div><video ref={remoteVideo} autoPlay playsInline /><small>Friend's camera</small></div>}
          </div>
          {countdown && <div className="studio-countdown">{countdown}</div>}
          <div className="studio-options">
            <button onClick={async()=>{try{await startCamera();}catch(e){setMessage(e.message);}}}>Enable my camera</button>
            {mode==="live" && <button onClick={joinLive}>Join live room</button>}
          </div>
          <label>Camera filter</label>
          <select value={filter} onChange={e=>setFilter(e.target.value)}>
            {FILTERS.map(([name,value])=><option key={name} value={value}>{name}</option>)}
          </select>
          <div className="studio-options">
            <button disabled={busy} onClick={async()=>{try{setBusy(true);await takeOne();}catch(e){setMessage(e.message);}finally{setBusy(false);}}}>Take one photo</button>
            <button disabled={busy} onClick={takeSequence}>Take candidate sequence</button>
            {mode==="live" && <button disabled={busy} onClick={liveCapture}>Capture both together</button>}
          </div>
          <label>Custom paper pattern</label>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>uploadPattern(e.target.files?.[0])} />
          <label>Print title</label>
          <input value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Our little moments…" />
        </section>
        <section className="studio-panel">
          <h2>Choose your favourite frames</h2>
          <p>{selected.length} selected · choose up to {targetCount}</p>
          <div className="studio-gallery">
            {photos.map(p=><button key={p.id} className={selected.includes(p.id)?"photo-choice picked":"photo-choice"} onClick={()=>toggleSelected(p.id)}>
              {p.url ? (
                <img src={p.url} alt="Captured photo" />
                ) : (
                <span className="photo-unavailable">Image unavailable — check storage permissions</span>
                )}
        <span>{selected.includes(p.id)?"✓ Selected":"Select photo"}</span>
            </button>)}
          </div>
          <div className="studio-options">
            <button onClick={exportStrip} disabled={!selected.length}>Download finished strip</button>
            <button onClick={()=>setSelected([])}>Clear selection</button>
          </div>
          <label>Decorate print</label>
          <div className="studio-options">
            {["💗","⭐","🐶","🎅","🌸","✨","🦋","😎"].map(s=><button key={s} onClick={()=>setSticker(s)} className={sticker===s?"chosen":""}>{s}</button>)}
          </div>
          <button className="studio-secondary" onClick={()=>setCaption(c=>c+" "+sticker)}>Add sticker to title</button>
          <button className="studio-secondary" onClick={()=>setDrawMode(v=>!v)}>{drawMode?"Drawing on — tap canvas":"Enable scribble mode"}</button>
          <canvas ref={canvasRef} width="1000" height="1200" className="studio-doodle" onClick={drawOnCanvas}/>
          <p className="studio-note">Select frames and download. Sticker/text/drawing tools are starter editing controls; full drag/resize/undo and face-anchored AR effects are future enhancements.</p>
        </section>
      </div>
      {showLeaveConfirm && (
  <div className="studio-modal-backdrop">
    <section
      className="studio-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-title"
    >
      <span className="studio-modal-icon">♡</span>
      <h2 id="leave-title">Leave the Photobooth?</h2>
      <p>
        Do you really want to leave? You can come back to this
        session later using its link.
      </p>

      <div className="studio-modal-actions">
        <button
          className="studio-stay-btn"
          onClick={() => setShowLeaveConfirm(false)}
        >
          Stay
        </button>

        <button
          className="studio-leave-btn"
          onClick={leavePhotobooth}
        >
          Leave
        </button>
      </div>
    </section>
  </div>
)}
    </main>
  );
}
