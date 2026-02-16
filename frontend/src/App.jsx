import { useEffect, useMemo, useRef, useState } from "react";

const apiBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:5050";
const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
const SUPPORTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

const toDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Unable to read selected photo."));
    reader.readAsDataURL(file);
  });

const App = () => {
  const [photo, setPhoto] = useState(null);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [activeSongId, setActiveSongId] = useState(null);
  const [statusMessage, setStatusMessage] = useState("Ready");

  const audioRefs = useRef({});
  const stopTimerRef = useRef(null);
  const abortRef = useRef(null);

  const photoPreview = useMemo(() => {
    if (!photo) return "";
    return URL.createObjectURL(photo);
  }, [photo]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }

      if (stopTimerRef.current) {
        window.clearTimeout(stopTimerRef.current);
      }

      Object.values(audioRefs.current).forEach((audio) => {
        if (!audio) return;
        audio.pause();
      });
    };
  }, []);

  const resetPlaybackTimer = () => {
    if (stopTimerRef.current) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
  };

  const stopAllAudio = () => {
    resetPlaybackTimer();
    Object.values(audioRefs.current).forEach((audio) => {
      if (!audio) return;
      audio.pause();
      audio.currentTime = 0;
    });
    setActiveSongId(null);
  };

  const validateSelectedFile = (file) => {
    if (!file) {
      throw new Error("Please upload a photo first.");
    }

    if (!SUPPORTED_TYPES.includes(file.type)) {
      throw new Error("Unsupported file type. Use JPG, PNG, WEBP, or HEIC.");
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error("Image too large. Max size is 6MB.");
    }
  };

  const submitRecommendationRequest = async (file, text, signal) => {
    const photoDataUrl = await toDataUrl(file);

    const response = await fetch(`${apiBaseUrl}/api/recommendations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal,
      body: JSON.stringify({
        photoName: file.name,
        photoDataUrl,
        description: text
      })
    });

    const rawText = await response.text();
    let payload = null;

    try {
      payload = rawText ? JSON.parse(rawText) : null;
    } catch (parseError) {
      throw new Error("Server returned invalid JSON response.");
    }

    if (!response.ok) {
      throw new Error(payload?.error || "Failed to get recommendations.");
    }

    if (!payload?.topSongs || payload.topSongs.length !== 10) {
      throw new Error("Unexpected response shape: top 10 songs were not returned.");
    }

    return payload;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    try {
      validateSelectedFile(photo);

      const normalizedDescription = description.trim().slice(0, 400);
      setLoading(true);
      setStatusMessage("Analyzing image and ranking songs...");
      setResult(null);
      stopAllAudio();

      if (abortRef.current) {
        abortRef.current.abort();
      }

      abortRef.current = new AbortController();

      const payload = await submitRecommendationRequest(
        photo,
        normalizedDescription,
        abortRef.current.signal
      );

      setResult(payload);
      setStatusMessage(`Done • request ${payload.requestId ?? "n/a"}`);
    } catch (submitError) {
      if (submitError.name === "AbortError") {
        setStatusMessage("Canceled.");
        return;
      }

      setError(submitError.message || "Unexpected error.");
      setStatusMessage("Failed");
    } finally {
      setLoading(false);
    }
  };

  const playTrendingSegment = async (song) => {
    stopAllAudio();

    const audio = audioRefs.current[song.id];
    if (!audio) return;

    try {
      audio.currentTime = song.preview.startSeconds;
      await audio.play();
      setActiveSongId(song.id);

      stopTimerRef.current = window.setTimeout(() => {
        if (audioRefs.current[song.id] !== audio) return;
        audio.pause();
        setActiveSongId((current) => (current === song.id ? null : current));
      }, song.preview.durationSeconds * 1000);
    } catch (audioError) {
      setError("Unable to play this preview in your browser.");
    }
  };

  return (
    <div className="app">
      <header className="hero">
        <h1>Instagram AI Song & Caption Recommender</h1>
        <p>
          Upload a photo, optionally add a description, and get ranked top 10 Instagram-ready songs
          with playable trending snippets and a caption suggestion.
        </p>
        <p className="status">Status: {statusMessage}</p>
      </header>

      <main className="layout">
        <section className="panel">
          <h2>1) Upload your post photo</h2>
          <form onSubmit={handleSubmit} className="form">
            <label className="field">
              <span>Photo (required)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                onChange={(event) => setPhoto(event.target.files?.[0] || null)}
              />
              <small>Allowed: JPG, PNG, WEBP, HEIC • Max size: 6MB</small>
            </label>

            <label className="field">
              <span>Description (optional)</span>
              <textarea
                rows="4"
                maxLength="400"
                placeholder="Example: Sunset beach walk with friends"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>

            <button type="submit" disabled={loading}>
              {loading ? "Analyzing photo..." : "Analyze & suggest songs"}
            </button>
          </form>

          {photoPreview ? <img src={photoPreview} alt="Preview" className="preview-image" /> : null}
          {error ? <p className="error">{error}</p> : null}
        </section>

        <section className="panel">
          <h2>2) AI + Database results</h2>
          {!result ? (
            <p className="placeholder">Your ranked recommendations will appear here.</p>
          ) : (
            <>
              <div className="result-meta">
                <p>
                  <strong>Detected mood signals:</strong> {result.detectedMoodSignals.join(", ")}
                </p>
                <p>
                  <strong>Suggested caption:</strong> {result.captionSuggestion}
                </p>
                <p>
                  <strong>Featured song:</strong> #{result.featuredSong.rank} {result.featuredSong.title} —{" "}
                  {result.featuredSong.artist}
                </p>
                <p>
                  <strong>Blend:</strong> AI {result.sourceBreakdown.aiWeight} + DB {" "}
                  {result.sourceBreakdown.databaseWeight}
                </p>
              </div>

              <ol className="song-list">
                {result.topSongs.map((song) => (
                  <li key={song.id} className="song-card">
                    <div>
                      <p className="song-title">
                        #{song.rank} {song.title} <span>— {song.artist}</span>
                      </p>
                      <p className="song-meta">
                        Match score: {song.recommendationScore} | Trend score: {song.instagramTrendScore}
                      </p>
                      <p className="song-meta">
                        Segment: {song.preview.startSeconds}s for {song.preview.durationSeconds}s ({song.preview.insight})
                      </p>
                    </div>
                    <div className="song-actions">
                      <button type="button" onClick={() => playTrendingSegment(song)}>
                        {activeSongId === song.id ? "Playing..." : "Play trending part"}
                      </button>
                      <audio
                        ref={(element) => {
                          audioRefs.current[song.id] = element;
                        }}
                        src={song.previewUrl}
                        preload="none"
                      />
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </main>
    </div>
  );
};

export default App;
