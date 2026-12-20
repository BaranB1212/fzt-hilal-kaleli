import React, { useEffect, useMemo, useState } from 'react';
import { Film, Pause, Play } from 'lucide-react';
import { ExerciseItem } from '../types/clinic';
import { PHYSIO_EXERCISES } from '../data/physioExercises';

interface ExerciseVisualProps {
  videoUrl?: string;
  gifUrl?: string;
  thumbUrl?: string;
  photoFrames?: string[];
  svgAnimationType?: ExerciseItem['svgAnimationType'];
  name: string;
  className?: string;
}

function getYouTubeEmbedUrl(url?: string): string | null {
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
  videoUrl,
  gifUrl,
  thumbUrl,
  photoFrames,
  svgAnimationType,
  name,
  className = 'w-full h-44',
}) => {
  const [imgError, setImgError] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [showVideoEmbed, setShowVideoEmbed] = useState(false);

  // Auto-resolve real-human photoFrames for legacy/seeded exercises that omitted photoFrames
  const resolvedPhotoFrames = useMemo(() => {
    if (Array.isArray(photoFrames) && photoFrames.length > 0) return photoFrames;
    const lower = name.toLowerCase();
    const byName = PHYSIO_EXERCISES.find(
      (e) =>
        e.name.toLowerCase() === lower ||
        lower.includes(e.name.toLowerCase().split('(')[0].trim()) ||
        (e.englishName && lower.includes(e.englishName.toLowerCase()))
    );
    if (byName?.photoFrames?.length) return byName.photoFrames;
    if (svgAnimationType) {
      const byAnim = PHYSIO_EXERCISES.find((e) => e.svgAnimationType === svgAnimationType);
      if (byAnim?.photoFrames?.length) return byAnim.photoFrames;
    }
    return undefined;
  }, [photoFrames, name, svgAnimationType]);

  const ytEmbed = getYouTubeEmbedUrl(videoUrl);
  const directVid = isDirectVideo(videoUrl);
  const hasPhotos = Array.isArray(resolvedPhotoFrames) && resolvedPhotoFrames.length > 0;

  useEffect(() => {
    if (!hasPhotos || resolvedPhotoFrames!.length < 2 || !playing) return;
    const timer = window.setInterval(() => {
      setFrameIdx((i) => (i + 1) % resolvedPhotoFrames!.length);
    }, 1150);
    return () => window.clearInterval(timer);
  }, [hasPhotos, resolvedPhotoFrames, playing]);

  // 1. Direct MP4 / WebM real video player
  if (directVid && videoUrl) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-black border border-[#E6E1D8] flex items-center justify-center ${className}`}
      >
        <video
          src={videoUrl}
          controls
          loop
          muted
          playsInline
          className="w-full h-full object-cover"
        />
        <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#3B665B]/90 text-white">
          Gerçek Video
        </span>
      </div>
    );
  }

  // 2. YouTube / Shorts embedded video (either active or click-to-play)
  if (ytEmbed && (showVideoEmbed || (!hasPhotos && !gifUrl))) {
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

  // 3. Real human HD photo-sequence animation (free-exercise-db — prioritized for realism!)
  if (hasPhotos && !imgError) {
    const currentSrc = resolvedPhotoFrames![frameIdx % resolvedPhotoFrames!.length];
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-[#111514] border border-[#E6E1D8] flex items-center justify-center group ${className}`}
      >
        <img
          src={currentSrc}
          alt={name}
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-opacity duration-300"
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
              className="absolute bottom-2 left-2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <div className="absolute bottom-2 right-2 flex items-center gap-1.5 bg-black/70 text-white text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
              <span>Gerçek Foto • {frameIdx + 1}/{resolvedPhotoFrames!.length}</span>
            </div>
          </>
        )}
      </div>
    );
  }

  // 4. Verified animated GIF (ExerciseGymGifsDB)
  if (gifUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl bg-white border border-[#E6E1D8] flex items-center justify-center ${className}`}
      >
        <img
          src={gifUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain bg-white"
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
        <span className="absolute bottom-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1E2422]/80 text-white">
          3D Animasyon
        </span>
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
