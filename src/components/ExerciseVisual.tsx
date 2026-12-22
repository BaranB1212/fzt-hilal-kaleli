import React, { useEffect, useMemo, useState } from 'react';
import { Film, Pause, Play } from 'lucide-react';
import { ExerciseItem } from '../types/clinic';
import { PHYSIO_EXERCISES } from '../data/physioExercises';

interface ExerciseVisualProps {
  exerciseId?: string;
  videoUrl?: string;
  gifUrl?: string;
  thumbUrl?: string;
  photoFrames?: string[];
  svgAnimationType?: ExerciseItem['svgAnimationType'];
  name: string;
  className?: string;
  /** Canlı egzersiz oynatıcısında YouTube videosunu otomatik/sessiz/döngülü başlatır */
  autoPlayVideo?: boolean;
  /** Günlük yaşam rehberi gibi egzersiz dışı kartlarda PHYSIO_EXERCISES fuzzy eşleşmesini kapatır */
  disableCoreFallback?: boolean;
}

function getYouTubeId(url?: string): string | null {
  if (!url) return null;
  const m = url.trim().match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/);
  return m?.[1] || null;
}

function getYouTubeEmbedUrl(url?: string, autoplay = false): string | null {
  const id = getYouTubeId(url);
  if (id) {
    const base = `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`;
    return autoplay ? `${base}&autoplay=1&mute=1&loop=1&playlist=${id}` : `${base}&autoplay=1`;
  }
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = trimmed.match(p);
    if (m?.[1]) {
      return `https://www.youtube.com/embed/${m[1]}?rel=0&modestbranding=1`;
    }
  }
  return null;
}

function isDirectVideo(url?: string): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url.trim());
}

export const ExerciseVisual: React.FC<ExerciseVisualProps> = ({
  exerciseId,
  videoUrl,
  gifUrl,
  thumbUrl,
  photoFrames,
  svgAnimationType,
  name,
  className = 'w-full h-44',
  autoPlayVideo = false,
  disableCoreFallback = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [showVideoEmbed, setShowVideoEmbed] = useState(false);

  // Auto-resolve real-human photoFrames for legacy/seeded exercises that omitted photoFrames
  const resolvedPhotoFrames = useMemo(() => {
    if (Array.isArray(photoFrames) && photoFrames.length > 0) return photoFrames;
    if (disableCoreFallback) return undefined;
    if (exerciseId) {
      const byId = PHYSIO_EXERCISES.find((e) => e.id === exerciseId);
      if (byId?.photoFrames?.length) return byId.photoFrames;
    }
    const lower = name.toLocaleLowerCase('tr-TR');
    const byName = PHYSIO_EXERCISES.find(
      (e) =>
        e.name.toLocaleLowerCase('tr-TR') === lower ||
        lower.includes(e.name.toLocaleLowerCase('tr-TR').split('(')[0].trim()) ||
        (e.englishName && lower.includes(e.englishName.toLocaleLowerCase('tr-TR')))
    );
    if (byName?.photoFrames?.length) return byName.photoFrames;
    // Keyword / svgAnimationType fallback
    const keyMap: Record<string, string> = {
      quad_set: 'physio_quad_set',
      clamshell: 'physio_clamshell',
      glute_bridge: 'physio_glute_bridge',
      cat_cow: 'physio_cat_cow',
      wall_angel: 'physio_wall_angel',
      chin_tuck: 'physio_chin_tuck',
      bird_dog: 'physio_bird_dog',
      pendulum: 'physio_pendulum',
      pelvic_tilt: 'physio_pelvic_tilt',
      mckenzie: 'physio_mckenzie',
      dead_bug: 'physio_dead_bug',
    };
    const mappedId = svgAnimationType ? keyMap[svgAnimationType] : undefined;
    if (mappedId) {
      const byMap = PHYSIO_EXERCISES.find((e) => e.id === mappedId);
      if (byMap?.photoFrames?.length) return byMap.photoFrames;
    }
    if (lower.includes('kuadriseps') || lower.includes('diz altı')) {
      return PHYSIO_EXERCISES.find((e) => e.id === 'physio_quad_set')?.photoFrames;
    }
    if (lower.includes('clamshell') || lower.includes('istiridye')) {
      return PHYSIO_EXERCISES.find((e) => e.id === 'physio_clamshell')?.photoFrames;
    }
    return undefined;
  }, [exerciseId, photoFrames, name, svgAnimationType, disableCoreFallback]);

  // Auto-upgrade legacy/saved patient program exercises to latest verified silent animations & HD videos
  const matchedCore = useMemo(() => {
    if (disableCoreFallback) return undefined;
    if (exerciseId) {
      const byId = PHYSIO_EXERCISES.find((e) => e.id === exerciseId);
      if (byId) return byId;
    }
    const lower = name.toLocaleLowerCase('tr-TR');
    const byName = PHYSIO_EXERCISES.find(
      (e) =>
        e.name.toLocaleLowerCase('tr-TR') === lower ||
        lower.includes(e.name.toLocaleLowerCase('tr-TR').split('(')[0].trim()) ||
        (e.englishName && lower.includes(e.englishName.toLocaleLowerCase('tr-TR')))
    );
    if (byName) return byName;
    const aliasId = lower.includes('dead bug')
      ? 'physio_dead_bug'
      : lower.includes('clamshell') || lower.includes('istiridye')
        ? 'physio_clamshell'
        : lower.includes('köprü') || lower.includes('glute bridge')
          ? 'physio_glute_bridge'
          : lower.includes('kedi') || lower.includes('cat-cow')
            ? 'physio_cat_cow'
            : lower.includes('pelvik tilt') || lower.includes('pelvic tilt')
              ? 'physio_pelvic_tilt'
              : lower.includes('kuadriseps') || lower.includes('slr')
                ? 'physio_slr'
                : undefined;
    return aliasId ? PHYSIO_EXERCISES.find((e) => e.id === aliasId) : undefined;
  }, [exerciseId, name, disableCoreFallback]);

  const isStaleBlockedUrl = (u?: string) => Boolean(u && /cdn\.jsdelivr\.net/i.test(u));
  const effectiveVideoUrl =
    videoUrl && !isStaleBlockedUrl(videoUrl) ? videoUrl : matchedCore?.videoUrl;
  const effectiveGifUrl =
    gifUrl && !isStaleBlockedUrl(gifUrl)
      ? gifUrl
      : matchedCore?.gifUrl || (gifUrl && !matchedCore?.videoUrl ? gifUrl : undefined);

  const ytEmbed = getYouTubeEmbedUrl(effectiveVideoUrl, autoPlayVideo);
  const ytId = getYouTubeId(effectiveVideoUrl);
  const directVid = isDirectVideo(effectiveVideoUrl);
  const hasPhotos = Array.isArray(resolvedPhotoFrames) && resolvedPhotoFrames.length > 0;

  useEffect(() => {
    if (!hasPhotos || resolvedPhotoFrames!.length < 2 || !playing) return;
    const timer = window.setInterval(() => {
      setFrameIdx((i) => (i + 1) % resolvedPhotoFrames!.length);
    }, 1150);
    return () => window.clearInterval(timer);
  }, [hasPhotos, resolvedPhotoFrames, playing]);

  // Reset image error state if visual props change (e.g. moving to next exercise in GuidedWorkoutPlayer!)
  useEffect(() => {
    setImgError(false);
    setFrameIdx(0);
    setShowVideoEmbed(false);
  }, [effectiveVideoUrl, effectiveGifUrl, exerciseId, name]);

  // 1. Direct MP4 / WebM real HD trainer video player (MacFit-style autoPlay + object-contain)
  if (directVid && effectiveVideoUrl) {
    const videoSrc = effectiveVideoUrl.includes('#') ? effectiveVideoUrl : `${effectiveVideoUrl}#t=0.5`;
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-[#111514] border border-[#E6E1D8] flex items-center justify-center ${className}`}
      >
        <video
          key={videoSrc}
          src={videoSrc}
          poster={thumbUrl}
          preload="auto"
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-contain bg-[#111514]"
        />
        <span className="print:hidden absolute top-2 right-2 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#2B5046]/90 text-white pointer-events-none">
          Sessiz HD Video
        </span>
      </div>
    );
  }

  // 2. YouTube / Shorts embedded video (either active or click-to-play)
  if (ytEmbed && ytId && !showVideoEmbed && !autoPlayVideo) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-black border border-[#E6E1D8] cursor-pointer group ${className}`}
        onClick={(e) => {
          e.stopPropagation();
          setShowVideoEmbed(true);
        }}
      >
        <img
          src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`}
          alt={name}
          loading="lazy"
          className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-14 h-14 rounded-full bg-[#C94A38]/95 group-hover:scale-110 transition-transform flex items-center justify-center shadow-lg">
            <Play className="w-6 h-6 text-white ml-0.5" />
          </span>
        </span>
        <span className="absolute top-2 right-2 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#2B5046]/90 text-white pointer-events-none">
          Fizyoterapist Videosu
        </span>
      </div>
    );
  }

  if (ytEmbed && (showVideoEmbed || autoPlayVideo || (!hasPhotos && !effectiveGifUrl))) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-black border border-[#E6E1D8] ${className}`}
      >
        <iframe
          src={ytEmbed}
          title={name}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full border-0"
        />
      </div>
    );
  }

  // 3. Smooth continuous animated GIF (ExerciseDB — fits screen cleanly with object-contain!)
  if (effectiveGifUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-white border border-[#E6E1D8] flex items-center justify-center ${className}`}
      >
        <img
          key={effectiveGifUrl}
          src={effectiveGifUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain bg-white p-1"
        />
        {ytEmbed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowVideoEmbed(true);
            }}
            className="absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#C94A38] text-white text-[10px] font-bold cursor-pointer"
          >
            <Film className="w-3 h-3" /> Video İzle
          </button>
        )}
        <span className="print:hidden absolute bottom-2 right-2 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#1C352E]/85 text-white pointer-events-none">
          Sessiz Akıcı Animasyon
        </span>
      </div>
    );
  }

  // 4. Real human HD photo-sequence animation (free-exercise-db — object-contain so never cropped!)
  if (hasPhotos && !imgError) {
    const currentSrc = resolvedPhotoFrames![frameIdx % resolvedPhotoFrames!.length];
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-[#151B19] border border-[#E6E1D8] flex items-center justify-center group ${className}`}
      >
        <img
          src={currentSrc}
          alt={name}
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain transition-opacity duration-300"
        />
        {ytEmbed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowVideoEmbed(true);
            }}
            className="absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#C94A38] hover:bg-[#A63525] text-white text-[10px] font-bold shadow-sm cursor-pointer"
          >
            <Film className="w-3 h-3" /> Video İzle
          </button>
        )}
        {resolvedPhotoFrames!.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPlaying((p) => !p);
              }}
              title={playing ? 'Duraklat' : 'Oynat'}
              className="print:hidden absolute bottom-2 left-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <div className="print:hidden absolute bottom-2 right-2 flex items-center gap-1.5 bg-black/70 text-white text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
              <span>Gerçek Foto • {frameIdx + 1}/{resolvedPhotoFrames!.length}</span>
            </div>
          </>
        )}
      </div>
    );
  }

  // 5. Fallback thumbnail
  if (thumbUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-white border border-[#E6E1D8] flex items-center justify-center ${className}`}
      >
        <img
          src={thumbUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-[#F3F7F5] border border-[#DDE7E2] flex items-center justify-center p-4 text-center ${className}`}
    >
      <div className="text-xs font-semibold text-[#3B665B]">{name}</div>
    </div>
  );
};
