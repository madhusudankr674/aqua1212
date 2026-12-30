import { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { MEDIA_SCHEME_PREFIX, resolveMediaUrl } from '../lib/imageUpload';

interface MediaImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function MediaImage({ src, alt, className = 'h-full w-full object-cover' }: MediaImageProps) {
  const isDeferred = src.startsWith(MEDIA_SCHEME_PREFIX);
  const [resolved, setResolved] = useState<string>(isDeferred ? '' : src);
  const [loading, setLoading] = useState<boolean>(isDeferred);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (!src.startsWith(MEDIA_SCHEME_PREFIX)) {
      setResolved(src);
      setLoading(false);
      return;
    }

    setLoading(true);
    resolveMediaUrl(src)
      .then((url) => {
        if (!active) return;
        if (url) {
          setResolved(url);
        } else {
          setFailed(true);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [src]);

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-sky-50 text-sky-700">
        <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading image" />
      </div>
    );
  }

  if (failed || !resolved) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-100 text-slate-500 p-2 text-center">
        <ImageOff className="h-5 w-5" aria-hidden="true" />
        <span className="text-[11px]">Photo unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
