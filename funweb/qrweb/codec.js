// Each symbol uses one QR byte segment. These are the version 40 byte limits.
const QRWeb = (() => {
  const limits = { L: 2953, M: 2331, Q: 1663, H: 1273 };
  const utf8 = new TextEncoder();
  const text = new TextDecoder('utf-8', { fatal: true });
  const maxSource = 65536;
  // A phone scanning a desktop preview can't open the desktop's localhost.
  const publicReader = 'https://qr.funweb.dev/';
  const reader = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    ? publicReader : new URL('./', location.href).href;
  qrcode.stringToBytes = value => Array.from(utf8.encode(value));

  function base64(bytes) {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }

  function unbase64(data) {
    return Uint8Array.from(atob(data.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  }

  // Bound decoded size before joining chunks, even for untrusted scans.
  async function transform(bytes, codec) {
    const reader = new Blob([bytes]).stream().pipeThrough(codec).getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxSource) {
        await reader.cancel();
        throw new Error('Page too large.');
      }
      chunks.push(value);
    }
    return new Uint8Array(await new Blob(chunks).arrayBuffer());
  }

  async function encode(value, format, isText) {
    const bytes = utf8.encode(value);
    if (bytes.length > maxSource) throw new Error('Keep the source under 64 KiB.');
    if (format === 'raw') return [value, 'plain text'];
    if (format === 'link' || format === 'packed') {
      if (!window.CompressionStream) throw new Error('Compression unavailable. Choose a data URL.');
      const base = format === 'packed' ? '' : reader;
      const compressed = await transform(bytes, new CompressionStream('deflate'));
      const token = base64(compressed).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
      return [base + '#q1.' + (isText ? 't' : 'h') + '.' + token, 'compressed'];
    }
    const prefix = 'data:text/' + (isText ? 'plain' : 'html') + ';charset=utf-8';
    const percent = prefix + ',' + encodeURIComponent(value);
    const binary = prefix + ';base64,' + base64(bytes);
    return format === 'base64' || (format === 'auto' && binary.length < percent.length)
      ? [binary, 'Base64'] : [percent, 'percent'];
  }

  async function decode(raw) {
    const value = raw.trim();
    if (!value || raw.length > maxSource * 3) throw new Error('Choose a nonempty, smaller code.');
    if (/^(?:https?:\/\/[^#]*#|#)q1\./i.test(value)) {
      const parts = value.slice(value.indexOf('#')).match(/^#q1\.([th])\.([A-Za-z0-9_-]+)$/);
      if (!parts || parts[2].length > maxSource) throw new Error('Incomplete reader link.');
      if (!window.DecompressionStream) throw new Error('This browser cannot decompress reader links.');
      const data = await transform(unbase64(parts[2]), new DecompressionStream('deflate'));
      return { isText: parts[1] === 't', value: text.decode(data) };
    }
    const match = value.match(/^data:text\/(html|plain)(?:;charset=utf-8)?(;base64)?,([\s\S]*)$/i);
    if (match) {
      const content = decodeURIComponent(match[3]);
      const source = match[2] ? text.decode(unbase64(content)) : content;
      if (utf8.encode(source).length > maxSource) throw new Error('Page too large.');
      return { isText: match[1].toLowerCase() === 'plain', value: source };
    }
    if (/^data:/i.test(value)) throw new Error('Use a text/html or text/plain data URL.');
    return { isText: true, value: raw };
  }

  function symbol(value, level) {
    const matrix = qrcode(0, level);
    matrix.addData(value, 'Byte');
    matrix.make();
    const count = matrix.getModuleCount();
    const total = count + 8; // Four white modules on each edge.
    const scale = Math.max(8, Math.ceil(1000 / total));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = scale * total;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Generated QR code');
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, total, total);
    ctx.fillStyle = 'black';
    let path = '';
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (!matrix.isDark(y, x)) continue;
        ctx.fillRect(x + 4, y + 4, 1, 1);
        path += `M${x+4},${y+4}h1v1h-1z`;
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${canvas.width}" height="${canvas.height}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${path}"/></svg>`;
    return { canvas, svg, total };
  }

  function scan(image, width, height) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' })?.data;
  }
  return { limits, reader, publicReader, encode, decode, symbol, scan, size: value => utf8.encode(value).length };
})();
