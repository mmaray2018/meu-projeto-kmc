const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB limit safe for serverless proxy responses
const MAX_HTML_BYTES = 350 * 1024;
const FETCH_TIMEOUT_MS = 12000;

const EXT_TO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  webm: 'audio/webm',
  aiff: 'audio/aiff',
};

export function inferAudioMimeFromUrl(urlStr: string): string {
  try {
    const cleanPath = new URL(urlStr).pathname.toLowerCase();
    const match = cleanPath.match(/\.([a-z0-9]+)$/);
    if (match && EXT_TO_MIME[match[1]]) {
      return EXT_TO_MIME[match[1]];
    }
  } catch {
    // Ignore parse error
  }
  return 'audio/mpeg';
}

export function isPrivateOrUnsafeHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  // Block private IPv4 ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // Block IPv6 ULA / link-local
  if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
    return true;
  }

  return false;
}

export function normalizeExternalAudioUrlServer(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const host = u.hostname.toLowerCase();

    // Dropbox share link -> direct raw stream
    if (host === 'dropbox.com' || host.endsWith('.dropbox.com')) {
      u.searchParams.delete('dl');
      u.searchParams.set('raw', '1');
      return u.toString();
    }

    // Google Drive share link -> direct download URL
    if (host === 'drive.google.com') {
      const fileMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
      const id = fileMatch?.[1] || u.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
      }
    }

    // GitHub blob link -> raw content
    if (host === 'github.com' && u.pathname.includes('/blob/')) {
      const rawPath = u.pathname.replace('/blob/', '/');
      return `https://raw.githubusercontent.com${rawPath}`;
    }

    return u.toString();
  } catch {
    return '';
  }
}

function extractAudioUrlFromHtml(html: string, baseUrl: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:audio:secure_url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:audio:secure_url["']/i,
    /<meta[^>]+property=["']og:audio["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:audio["']/i,
    /<audio[^>]+src=["']([^"']+)["']/i,
    /<source[^>]+src=["']([^"']+\.(?:mp3|wav|ogg|m4a|aac|flac|webm|opus)(?:\?[^"']*)?)["']/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      try {
        const resolved = new URL(m[1].trim(), baseUrl);
        if (
          (resolved.protocol === 'http:' || resolved.protocol === 'https:') &&
          !isPrivateOrUnsafeHost(resolved.hostname)
        ) {
          return resolved.toString();
        }
      } catch {
        // Ignore malformed extracted URL
      }
    }
  }
  return null;
}

function isPlayableContentType(contentType: string): boolean {
  const ct = contentType.split(';')[0].trim().toLowerCase();
  return (
    ct.startsWith('audio/') ||
    ct === 'video/mp4' ||
    ct === 'video/webm' ||
    ct === 'application/ogg' ||
    ct === 'application/octet-stream' ||
    ct === 'binary/octet-stream'
  );
}

async function fetchWithTimeout(targetUrl: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; KMCBarcelonaAudioResolver/1.0)',
        Accept: 'audio/*,application/ogg,video/mp4,*/*;q=0.8',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export type AudioProxyResult =
  | {
      ok: true;
      buffer: Uint8Array;
      contentType: string;
    }
  | {
      ok: false;
      statusCode: number;
      code: 'invalid_url' | 'not_direct_audio' | 'too_large' | 'fetch_failed';
      message: string;
    };

export async function resolveAndFetchAudio(rawUrl: string): Promise<AudioProxyResult> {
  const normalized = normalizeExternalAudioUrlServer(rawUrl);
  if (!normalized) {
    return {
      ok: false,
      statusCode: 400,
      code: 'invalid_url',
      message: 'URL de áudio inválida.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return {
      ok: false,
      statusCode: 400,
      code: 'invalid_url',
      message: 'URL de áudio inválida.',
    };
  }

  if (isPrivateOrUnsafeHost(parsed.hostname)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'invalid_url',
      message: 'Endereço não permitido.',
    };
  }

  let response: Response;
  try {
    response = await fetchWithTimeout(parsed.toString());
  } catch {
    return {
      ok: false,
      statusCode: 502,
      code: 'fetch_failed',
      message: 'Não foi possível acessar esta URL de áudio.',
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      statusCode: 502,
      code: 'fetch_failed',
      message: `Servidor externo retornou erro ${response.status}.`,
    };
  }

  let ct = (response.headers.get('content-type') || '').toLowerCase();
  let finalUrl = response.url || parsed.toString();

  // If HTML page, try extracting og:audio or <audio>/<source> tag once
  if (ct.includes('text/html') || ct.includes('application/xhtml')) {
    try {
      const rawText = (await response.text()).slice(0, MAX_HTML_BYTES);
      const extracted = extractAudioUrlFromHtml(rawText, finalUrl);
      if (!extracted) {
        return {
          ok: false,
          statusCode: 422,
          code: 'not_direct_audio',
          message: 'Esta URL abre uma página web e não um arquivo de áudio direto.',
        };
      }
      const nextRes = await fetchWithTimeout(extracted);
      if (!nextRes.ok) {
        return {
          ok: false,
          statusCode: 422,
          code: 'not_direct_audio',
          message: 'Não foi possível extrair um áudio reproduzível desta página.',
        };
      }
      response = nextRes;
      ct = (nextRes.headers.get('content-type') || '').toLowerCase();
      finalUrl = nextRes.url || extracted;
    } catch {
      return {
        ok: false,
        statusCode: 422,
        code: 'not_direct_audio',
        message: 'Esta URL não aponta para um arquivo de áudio direto.',
      };
    }
  }

  if (!isPlayableContentType(ct)) {
    return {
      ok: false,
      statusCode: 422,
      code: 'not_direct_audio',
      message: 'O link não retornou um arquivo de áudio compatível.',
    };
  }

  const contentLengthHeader = Number(response.headers.get('content-length') || 0);
  if (contentLengthHeader > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      statusCode: 413,
      code: 'too_large',
      message: 'O arquivo de áudio da URL ultrapassa o limite de 15 MB.',
    };
  }

  const arrayBuf = await response.arrayBuffer();
  if (arrayBuf.byteLength > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      statusCode: 413,
      code: 'too_large',
      message: 'O arquivo de áudio da URL ultrapassa o limite de 15 MB.',
    };
  }

  const cleanCt = ct.split(';')[0].trim();
  const resolvedMime =
    !cleanCt || cleanCt === 'application/octet-stream' || cleanCt === 'binary/octet-stream'
      ? inferAudioMimeFromUrl(finalUrl)
      : cleanCt;

  return {
    ok: true,
    buffer: new Uint8Array(arrayBuf),
    contentType: resolvedMime,
  };
}
