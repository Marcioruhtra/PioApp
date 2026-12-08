import React, { useEffect, useState } from 'react';
import { dataUrlToBlob } from '../../utils/fileUpload';
import { useCloudBlobSrc } from './CloudImage';

interface Base64PdfFrameProps {
  base64: string;
  title: string;
  className?: string;
}

export const Base64PdfFrame: React.FC<Base64PdfFrameProps> = ({
  base64,
  title,
  className = 'w-full h-[60vh] rounded bg-white',
}) => {
  const { resolvedSrc, isLoading } = useCloudBlobSrc(base64);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedSrc) {
      setBlobUrl(null);
      return;
    }

    const blob = dataUrlToBlob(resolvedSrc);
    if (!blob) {
      setBlobUrl(resolvedSrc);
      return;
    }

    const objectUrl = URL.createObjectURL(blob);
    setBlobUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [resolvedSrc]);

  if (isLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500 text-xs">
        A carregar documento PDF da nuvem...
      </div>
    );
  }

  if (!blobUrl) return null;

  return <iframe src={blobUrl} title={title} className={className} />;
};
