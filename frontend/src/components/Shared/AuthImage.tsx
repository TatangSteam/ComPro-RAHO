"use client";
import React, { useEffect, useRef, useState } from 'react';
import { createAuthenticatedObjectUrl } from '@/lib/fileApi';

interface Props extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
}

export default function AuthImage({ src, alt, loading = 'lazy', ...rest }: Props) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [nearViewport, setNearViewport] = useState(loading === 'eager');
  const [objectUrl, setObjectUrl] = useState<string | undefined>(undefined);
  const objectUrlRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!src || nearViewport) return;
    const image = imageRef.current;
    if (!image) return;
    if (loading === 'eager' || !('IntersectionObserver' in window)) {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNearViewport(true);
      observer.disconnect();
    }, {root: image.closest('.home-scroll-snap'), rootMargin: '200px 0px'});
    observer.observe(image);
    return () => observer.disconnect();
  }, [src, loading, nearViewport]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    // Release the previous blob before starting another request. This is
    // important when a list is filtered or paginated quickly.
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = undefined;
    }
    setObjectUrl(undefined);

    async function load() {
      if (!src || !nearViewport) return;
      const url = await createAuthenticatedObjectUrl(src, controller.signal);
      if (cancelled) {
        // The request may finish after unmount/prop change. Do not leave the
        // generated blob URL alive in that case.
        if (url) URL.revokeObjectURL(url);
        return;
      }

      objectUrlRef.current = url;
      setObjectUrl(url);
    }

    load();

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = undefined;
      }
    };
  }, [src, nearViewport]);

  // Avoid rendering an empty `src` while the authenticated request is in
  // flight. Empty-src images can trigger an unnecessary document request and
  // retain a decoded page-sized image in the browser cache.
  if (!src) return null;

  return (
    <img 
      ref={imageRef}
      src={objectUrl}
      alt={alt} 
      loading={loading}
      {...rest} 
      style={objectUrl ? rest.style : {...rest.style, visibility: 'hidden'}}
    />
  );
}
