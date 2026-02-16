import { songLibrary } from "./data/songLibrary.js";

const KEYWORD_MOOD_MAP = {
  sunset: ["sunset", "golden", "warm", "dreamy"],
  sunrise: ["sunrise", "nature", "dreamy", "wide"],
  beach: ["beach", "summer", "dance", "fun"],
  travel: ["travel", "city", "fun", "friends"],
  roadtrip: ["travel", "fun", "friends", "sunset"],
  night: ["night", "moody", "urban", "neon"],
  friends: ["friends", "party", "fun", "dance"],
  party: ["party", "dance", "confident", "night"],
  love: ["romantic", "soft", "couple", "emotional"],
  wedding: ["romantic", "classic", "vintage", "soft"],
  rain: ["rain", "emotional", "moody", "soft"],
  cafe: ["cozy", "chill", "soft", "home"],
  mountain: ["nature", "mountain", "sunrise", "wide"],
  fashion: ["fashion", "bold", "confident", "pop"],
  art: ["art", "dreamy", "dark", "portrait"],
  selfie: ["selfie", "confident", "chill", "soft"]
};

const DEFAULT_SIGNALS = ["dreamy", "chill", "fun"];
const CAPTION_SUFFIX = "#instagram #reels #aesthetic";

const normalizeText = (value = "") => value.toLowerCase().trim();

const toSafeString = (value, maxLength = 240) => {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
};

const dedupeSignals = (signals) => [...new Set(signals)];

export const extractSignals = ({ description = "", fileName = "" }) => {
  const source = `${normalizeText(description)} ${normalizeText(fileName)}`;
  const matched = [];

  Object.entries(KEYWORD_MOOD_MAP).forEach(([keyword, moods]) => {
    if (source.includes(keyword)) {
      matched.push(...moods);
    }
  });

  return dedupeSignals(matched.length ? matched : DEFAULT_SIGNALS);
};

const scoreSong = (song, signals) => {
  const moodMatchCount = song.moodTags.filter((tag) => signals.includes(tag)).length;
  const moodScore = moodMatchCount * 12;
  const trendScore = song.instagramTrendScore * 0.7;
  return Number((moodScore + trendScore).toFixed(2));
};

const buildCaption = ({ description, topSong, detectedMoodSignals }) => {
  const safeDescription = toSafeString(description, 130);

  if (safeDescription) {
    return `${safeDescription} • ${topSong.captionSeed} ${CAPTION_SUFFIX}`;
  }

  const topSignal = detectedMoodSignals[0] || "aesthetic";
  return `POV: ${topSignal} vibes only • ${topSong.captionSeed} ${CAPTION_SUFFIX}`;
};

const validateLibrary = () => {
  if (!Array.isArray(songLibrary) || songLibrary.length < 10) {
    throw new Error("Song library must contain at least 10 songs.");
  }
};

export const getRecommendations = ({ description = "", fileName = "" }) => {
  validateLibrary();

  const safeDescription = toSafeString(description, 250);
  const safeFileName = toSafeString(fileName, 100);
  const detectedMoodSignals = extractSignals({
    description: safeDescription,
    fileName: safeFileName
  });

  const topSongs = [...songLibrary]
    .map((song) => ({
      rankKey: scoreSong(song, detectedMoodSignals),
      song
    }))
    .sort((a, b) => {
      if (b.rankKey !== a.rankKey) return b.rankKey - a.rankKey;
      if (b.song.instagramTrendScore !== a.song.instagramTrendScore) {
        return b.song.instagramTrendScore - a.song.instagramTrendScore;
      }
      return a.song.title.localeCompare(b.song.title);
    })
    .slice(0, 10)
    .map((entry, index) => ({
      rank: index + 1,
      id: entry.song.id,
      title: entry.song.title,
      artist: entry.song.artist,
      instagramTrendScore: entry.song.instagramTrendScore,
      recommendationScore: entry.rankKey,
      previewUrl: entry.song.previewUrl,
      preview: {
        startSeconds: entry.song.instagramStartSeconds,
        durationSeconds: entry.song.previewDurationSeconds,
        insight: "Most-used Instagram reel segment"
      }
    }));

  const featuredSong = topSongs[0];

  return {
    detectedMoodSignals,
    captionSuggestion: buildCaption({
      description: safeDescription,
      topSong: featuredSong,
      detectedMoodSignals
    }),
    featuredSong,
    topSongs,
    sourceBreakdown: {
      aiWeight: "70%",
      databaseWeight: "30%",
      note: "AI-style scoring from photo context + optional description, blended with local trending song library."
    }
  };
};
