import React, { useEffect, useState } from 'react';
import {
  getCachedCloudBlobSync,
  isCloudBlobRef,
  resolveCloudBlobDataUrl,
} from '../../services/cloudBlobService';

export function useCloudBlobSrc(src?: string | null): {
  resolvedSrc: string | undefined;
  isLoading: boolean;
} {
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(() => {
    if (!src) return undefined;
    if (!isCloudBlobRef(src)) return src;
    return getCachedCloudBlobSync(src);
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!src) return false;
    if (!isCloudBlobRef(src)) return false;
    return !getCachedCloudBlobSync(src);
  });

  useEffect(() => {
    let active = true;
    if (!src) {
      setResolvedSrc(undefined);
      setIsLoading(false);
      return;
    }
    if (!isCloudBlobRef(src)) {
      setResolvedSrc(src);
      setIsLoading(false);
      return;
    }

    const syncHit = getCachedCloudBlobSync(src);
    if (syncHit) {
      setResolvedSrc(syncHit);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    resolveCloudBlobDataUrl(src)
      .then((dataUrl) => {
        if (!active) return;
        setResolvedSrc(dataUrl || undefined);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [src]);

  return { resolvedSrc, isLoading };
}

interface CloudImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallback?: React.ReactNode;
}

export const CloudImage: React.FC<CloudImageProps> = ({
  src,
  fallback = null,
  alt = '',
  ...rest
}) => {
  const { resolvedSrc } = useCloudBlobSrc(src);
  if (!resolvedSrc) {
    return <>{fallback}</>;
  }
  return <img src={resolvedSrc} alt={alt} {...rest} />;
};
