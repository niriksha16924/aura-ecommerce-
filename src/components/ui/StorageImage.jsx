import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { supabase } from '../../lib/supabase';

export function StorageImage({ path, alt = '', className = 'h-12 w-12 rounded-lg object-cover' }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setUrl('');

    if (!path) return undefined;
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/')) {
      setUrl(path);
      return undefined;
    }
    if (!supabase) return undefined;

    supabase.storage
      .from('aura-media')
      .createSignedUrl(path, 3600)
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data?.signedUrl) {
          setFailed(true);
        } else {
          setUrl(data.signedUrl);
        }
      });

    return () => {
      active = false;
    };
  }, [path]);

  if (!path || failed || !url) {
    return (
      <div
        className={`flex items-center justify-center border border-aura-border bg-aura-cream text-aura-taupe ${className}`}
        aria-label={alt || 'No image'}
      >
        <ImageOff className="h-4 w-4" />
      </div>
    );
  }

  return <img src={url} alt={alt} className={className} onError={() => setFailed(true)} />;
}
