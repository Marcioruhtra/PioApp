import React, { useEffect, useState } from 'react';
import { dataUrlToBlob } from '../../utils/fileUpload';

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
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!base64) {
      setBlobUrl(null);
      return;
    }

    const blob = dataUrlToBlob(base64);
    if (!blob) {
      setBlobUrl(base64);
      return;
    }

    const objectUrl = URL.createObjectURL(blob);
    setBlobUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [base64]);

  if (!blobUrl) return null;

  return <iframe src={blobUrl} title={title} className={className} />;
};
