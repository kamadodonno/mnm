
import { useEffect, useRef, useState } from "react";
import "./PhotoBooth.css";

const filters = [
  { name: "Original", value: "none" },
  { name: "Vintage", value: "sepia(0.65) contrast(1.08) saturate(0.85)" },
  { name: "B&W", value: "grayscale(1) contrast(1.12)" },
  { name: "Warm", value: "sepia(0.25) saturate(1.35)" },
  { name: "Cool", value: "saturate(0.85) hue-rotate(12deg)" },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function PhotoBooth() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [filter, setFilter] = useState(filters[0]);
  const [photos, setPhotos] = useState([]);
  const [strip, setStrip] = useState("");
  const [countdown, setCountdown] = useState(null);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access requires HTTPS or localhost.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        if (!mounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
        setCameraError("");
      } catch (error) {
        if (mounted) {
          setCameraError(
            error.name === "NotAllowedError"
              ? "Camera permission was denied. Allow camera access in your browser settings."
              : error.message || "Could not start the camera."
          );
        }
      }
    }

    startCamera();

    return () => {
      mounted = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;

    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 675;

    const context = canvas.getContext("2d");
    context.save();
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
    context.filter = filter.value;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    context.restore();

    return canvas.toDataURL("image/jpeg", 0.92);
  }

  async function startStrip() {
    if (!cameraReady || capturing) return;

    setCapturing(true);
    setPhotos([]);
    setStrip("");

    const newPhotos = [];

    for (let shot = 0; shot < 3; shot++) {
      for (let number = 3; number > 0; number--) {
        setCountdown(number);
        await wait(1000);
      }

      setCountdown("📸");
      await wait(250);

      const photo = capturePhoto();
      if (photo) newPhotos.push(photo);

      setPhotos([...newPhotos]);
      await wait(700);
    }

    setCountdown(null);
    setCapturing(false);

    if (newPhotos.length === 3) {
      createStrip(newPhotos);
    }
  }

  function createStrip(images) {
    const width = 760;
    const photoHeight = 570;
    const padding = 28;
    const header = 110;
    const footer = 90;
    const gap = 18;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height =
      header + padding * 2 + photoHeight * 3 + gap * 2 + footer;

    const context = canvas.getContext("2d");

    context.fillStyle = "#fffaf7";
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.fillStyle = "#30283b";
    context.textAlign = "center";
    context.font = "bold 35px Georgia";
    context.fillText("little moments ♡", width / 2, 65);

    context.font = "16px Arial";
    context.fillStyle = "#806d7c";
    context.fillText("MNM PHOTOBOOTH", width / 2, 94);

    let loaded = 0;

    images.forEach((src, index) => {
      const image = new Image();

      image.onload = () => {
        context.drawImage(
          image,
          padding,
          header + padding + index * (photoHeight + gap),
          width - padding * 2,
          photoHeight
        );

        loaded++;

        if (loaded === images.length) {
          context.fillStyle = "#806d7c";
          context.font = "17px Arial";
          context.fillText(
            "made with love · MNM",
            width / 2,
            canvas.height - 35
          );

          setStrip(canvas.toDataURL("image/jpeg", 0.94));
        }
      };

      image.src = src;
    });
  }

  function downloadStrip() {
    if (!strip) return;

    const link = document.createElement("a");
    link.href = strip;
    link.download = "mnm-photo-strip.jpg";
    link.click();
  }

  function clearPhotos() {
    setPhotos([]);
    setStrip("");
  }

  return (
    <section className="booth-page">
      <div className="booth-heading">
        <span className="eyebrow">SMILE, YOU'RE ON CAMERA ✦</span>
        <h1>Our little Photobooth</h1>
        <p>Three clicks, one lovely memory.</p>
      </div>

      <div className="booth-layout">
        <section className="booth-camera-card">
          <div className="booth-camera-top">
            <span>LIVE CAMERA</span>
            <span className={cameraReady ? "camera-status ready" : "camera-status"}>
              {cameraReady ? "● CAMERA READY" : "● CONNECTING"}
            </span>
          </div>

          <div className="booth-preview">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              style={{ filter: filter.value }}
            />

            {!cameraReady && (
              <div className="booth-camera-overlay">
                {cameraError || "Starting your camera..."}
              </div>
            )}

            {countdown !== null && (
              <div className="booth-countdown">{countdown}</div>
            )}
          </div>

          {cameraError && (
            <button
              className="booth-secondary"
              onClick={() => window.location.reload()}
            >
              Try camera again
            </button>
          )}

          <div className="booth-filter-area">
            <span className="booth-label">CHOOSE YOUR FILTER</span>
            <div className="booth-filters">
              {filters.map((item) => (
                <button
                  key={item.name}
                  className={filter.name === item.name ? "booth-filter selected" : "booth-filter"}
                  onClick={() => setFilter(item)}
                  disabled={capturing}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          <button
            className="booth-capture"
            onClick={startStrip}
            disabled={!cameraReady || capturing}
          >
            {capturing ? "Capturing your memories..." : "📸 Take 3-photo strip"}
          </button>

          <p className="booth-hint">
            You'll get a 3-second countdown before each photo.
          </p>
        </section>

        <section className="booth-result-card">
          <div className="booth-result-heading">
            <div>
              <span className="booth-label">YOUR CREATION</span>
              <h2>Photo strip</h2>
            </div>
            {photos.length > 0 && (
              <span className="booth-photo-count">{photos.length}/3</span>
            )}
          </div>

          {strip ? (
            <>
              <img className="booth-strip-image" src={strip} alt="Your MNM photo strip" />
              <button className="booth-capture" onClick={downloadStrip}>
                ↓ Download photo strip
              </button>
              <button className="booth-secondary" onClick={clearPhotos}>
                Take another set
              </button>
            </>
          ) : (
            <div className="booth-empty">
              {photos.length > 0 ? (
                <div className="booth-mini-grid">
                  {photos.map((photo, index) => (
                    <img key={index} src={photo} alt={`Captured photo ${index + 1}`} />
                  ))}
                </div>
              ) : (
                <>
                  <div className="booth-empty-icon">♡</div>
                  <h3>Your memories go here</h3>
                  <p>Take your first photo strip and it'll appear here.</p>
                </>
              )}
            </div>
          )}

          <p className="booth-private-note">
            Photos stay in this session until you download them.
          </p>
        </section>
      </div>
    </section>
  );
}
