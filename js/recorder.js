// 一键录制 3D 画面 + 立体声 ASMR 音轨（兼容 iOS/iPadOS Safari MP4 与 Chrome WebM）
import { t } from './i18n.js';

export function createRecorder({ canvas, getAudioStream, onStateChange }) {
  let recorder = null;
  let chunks = [];
  let timer = null;
  let startMs = 0;
  let active = false;

  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    for (const m of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(m)) return m;
      } catch {}
    }
    return '';
  }

  function formatElapsed(ms) {
    const sec = Math.floor(ms / 1000);
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  async function saveBlob(blob, mime) {
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const filename = `crunchy-squishy-asmr-${Date.now()}.${ext}`;
    const file = new File([blob], filename, { type: blob.type || mime || 'video/mp4' });

    // iOS / iPadOS 优先呼出系统分享面板（可直接存到相册）
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: t('rec.shareTitle') });
        return { shared: true, filename };
      } catch (e) {
        if (e && e.name === 'AbortError') return { shared: false, cancelled: true, filename };
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return { shared: false, filename };
  }

  function start() {
    if (active) return false;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      onStateChange?.({ active: false, error: t('rec.unsupported') });
      return false;
    }

    const mime = pickMime();
    const videoStream = canvas.captureStream(60);
    const tracks = [...videoStream.getVideoTracks()];
    const audioStream = getAudioStream?.();
    if (audioStream) {
      for (const t of audioStream.getAudioTracks()) tracks.push(t);
    }

    const combined = new MediaStream(tracks);
    chunks = [];
    try {
      recorder = mime
        ? new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 6_000_000 })
        : new MediaRecorder(combined);
    } catch (e) {
      onStateChange?.({ active: false, error: t('rec.initFailed', { message: e.message || e }) });
      return false;
    }

    recorder.ondataavailable = ev => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = async () => {
      clearInterval(timer);
      active = false;
      onStateChange?.({ active: false, elapsed: '00:00', saving: true });
      const finalMime = recorder.mimeType || mime || 'video/webm';
      const blob = new Blob(chunks, { type: finalMime });
      chunks = [];
      for (const t of videoStream.getTracks()) t.stop();
      if (blob.size > 0) {
        window.sqGA?.event('record_complete', {});
        const res = await saveBlob(blob, finalMime);
        if (res.shared) window.sqGA?.event('share', { method: 'native', content_type: 'video' });
        else if (!res.cancelled) window.sqGA?.event('video_download', {});
        onStateChange?.({ active: false, elapsed: '00:00', saving: false, saved: res });
      } else {
        onStateChange?.({ active: false, elapsed: '00:00', saving: false });
      }
    };

    recorder.start(250);
    window.sqGA?.event('record_start', {});
    active = true;
    startMs = Date.now();
    onStateChange?.({ active: true, elapsed: '00:00' });
    timer = setInterval(() => {
      const elapsedMs = Date.now() - startMs;
      onStateChange?.({ active: true, elapsed: formatElapsed(elapsedMs) });
      if (elapsedMs >= 60_000) stop(); // 防止长时间录制内存爆掉，最长 60s
    }, 250);
    return true;
  }

  function stop() {
    if (!active || !recorder) return;
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {}
  }

  function toggle() {
    if (active) stop();
    else start();
  }

  return {
    start,
    stop,
    toggle,
    get active() { return active; },
  };
}
