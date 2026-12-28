/* © 2026 HuaBofeng · https://github.com/HuaBofeng/neteasemusic-cloudflare */
(() => {
  "use strict";

  const OUTPUT_FORMATS = {
    wav: {
      label: "WAV",
      ext: "wav",
      mime: "audio/wav",
      rates: [44100, 48000, 96000],
      qualityLabel: "位深",
      qualities: [
        { value: 16, label: "16-bit PCM" },
        { value: 24, label: "24-bit PCM" },
        { value: 32, label: "32-bit Float" }
      ],
      spec: (options) => `${qualityLabel("wav", options.quality)} · ${options.sampleRate} Hz`
    },
    mp3: {
      label: "MP3",
      ext: "mp3",
      mime: "audio/mpeg",
      rates: [44100, 48000],
      qualityLabel: "码率",
      qualities: [
        { value: 128, label: "128 kbps" },
        { value: 192, label: "192 kbps" },
        { value: 320, label: "320 kbps" }
      ],
      spec: (options) => `${options.quality} kbps CBR · ${options.sampleRate} Hz`
    },
    flac: {
      label: "FLAC",
      ext: "flac",
      mime: "audio/flac",
      rates: [44100, 48000, 96000],
      qualityLabel: "位深",
      qualities: [
        { value: 16, label: "16-bit" },
        { value: 24, label: "24-bit" }
      ],
      spec: (options) => `${options.quality}-bit · ${options.sampleRate} Hz`
    },
    ogg: {
      label: "OGG",
      ext: "ogg",
      mime: "audio/ogg",
      rates: [44100, 48000],
      qualityLabel: "质量",
      qualities: [
        { value: 1, label: "标准" },
        { value: 3, label: "较高" },
        { value: 6, label: "高" },
        { value: 8, label: "极高" }
      ],
      spec: (options) => `${qualityLabel("ogg", options.quality)} · Vorbis · ${options.sampleRate} Hz`
    }
  };

  const files = [];
  let nextId = 1;
  let running = false;
  const downloadTimers = new Map();
  let root = null;
  let selectedFormat = "wav";
  const scriptPromises = new Map();
  const encoderPromises = new Map();
  let flacLoader = null;

  const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  function formatBytes(value) {
    const bytes = Number(value) || 0;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }

  function qualityLabel(formatKey, value) {
    const format = OUTPUT_FORMATS[formatKey] || OUTPUT_FORMATS.wav;
    return (format.qualities.find((item) => item.value === Number(value)) || format.qualities[0]).label;
  }

  function currentFormatKey() {
    const select = root?.querySelector("#convertFormat");
    return select && OUTPUT_FORMATS[select.value] ? select.value : "wav";
  }

  function currentSettings() {
    const format = currentFormatKey();
    const definition = OUTPUT_FORMATS[format];
    const rateValue = Number(root?.querySelector("#convertSampleRate")?.value);
    const qualityValue = Number(root?.querySelector("#convertQuality")?.value);
    const sampleRate = definition.rates.includes(rateValue) ? rateValue : definition.rates[0];
    const quality = definition.qualities.some((item) => item.value === qualityValue)
      ? qualityValue
      : definition.qualities[0].value;
    return { format, sampleRate, quality };
  }

  function itemSpec(item) {
    const format = item.format || currentFormatKey();
    const definition = OUTPUT_FORMATS[format] || OUTPUT_FORMATS.wav;
    const sampleRate = item.sampleRate || definition.rates[0];
    const quality = item.quality || definition.qualities[0].value;
    return definition.spec({ sampleRate, quality });
  }

  function outputName(name, formatKey) {
    const definition = OUTPUT_FORMATS[formatKey] || OUTPUT_FORMATS.wav;
    const base = String(name || "audio").replace(/\.[^./\\]+$/, "");
    return `${base || "audio"}.${definition.ext}`;
  }

  function loadScript(src) {
    if (scriptPromises.has(src)) return scriptPromises.get(src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("编码器脚本加载失败"));
      document.head.appendChild(script);
    }).catch((error) => {
      scriptPromises.delete(src);
      throw error;
    });
    scriptPromises.set(src, promise);
    return promise;
  }

  async function getEncoder(mimeType, wasmPath) {
    await loadScript("/assets/audio/wasm-media-encoder.min.js");
    const library = window.WasmMediaEncoder;
    if (!library || typeof library.createEncoder !== "function") {
      throw new Error("MP3/OGG 编码器不可用");
    }
    if (!encoderPromises.has(mimeType)) {
      const promise = library.createEncoder(mimeType, wasmPath).catch((error) => {
        encoderPromises.delete(mimeType);
        throw error;
      });
      encoderPromises.set(mimeType, promise);
    }
    return encoderPromises.get(mimeType);
  }

  function decodeAudio(arrayBuffer, sampleRate) {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) return Promise.reject(new Error("当前浏览器不支持离线音频解码"));
    let ctx;
    try {
      ctx = new Offline(1, 1, sampleRate);
    } catch {
      return Promise.reject(new Error("无法创建音频解码上下文"));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const ok = (buffer) => {
        if (settled || !buffer) return;
        settled = true;
        resolve(buffer);
      };
      const fail = (error) => {
        if (settled) return;
        settled = true;
        reject(error instanceof Error ? error : new Error("音频解码失败"));
      };
      try {
        const result = ctx.decodeAudioData(arrayBuffer, ok, fail);
        if (result && typeof result.then === "function") result.then(ok, fail);
      } catch (error) {
        fail(error);
      }
    });
  }

  function channelSlices(buffer, start, end) {
    const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
    const slices = [];
    for (let c = 0; c < channels; c += 1) {
      const data = buffer.getChannelData(c);
      slices.push(start === 0 && end >= buffer.length ? data : data.subarray(start, end));
    }
    return slices;
  }

  function concatChunks(chunks) {
    let total = 0;
    chunks.forEach((chunk) => { total += chunk.length; });
    const output = new Uint8Array(total);
    let offset = 0;
    chunks.forEach((chunk) => { output.set(chunk, offset); offset += chunk.length; });
    return output;
  }

  async function encodeWav(buffer, bitDepth, onProgress) {
    const sourceChannels = Math.max(1, buffer.numberOfChannels);
    const channels = Math.min(2, sourceChannels);
    const frames = buffer.length;
    const sampleRate = buffer.sampleRate;
    const isFloat = bitDepth === 32;
    const bytesPerSample = bitDepth === 16 ? 2 : bitDepth === 24 ? 3 : 4;
    const dataSize = frames * channels * bytesPerSample;
    const headerSize = isFloat ? 58 : 44;
    const totalSize = headerSize + dataSize;
    const output = new ArrayBuffer(totalSize);
    const view = new DataView(output);
    const bytes = new Uint8Array(output);
    let offset = 0;
    const writeString = (value) => {
      for (let i = 0; i < value.length; i += 1) bytes[offset + i] = value.charCodeAt(i);
      offset += value.length;
    };
    const writeU16 = (value) => { view.setUint16(offset, value, true); offset += 2; };
    const writeU32 = (value) => { view.setUint32(offset, value >>> 0, true); offset += 4; };

    writeString("RIFF");
    writeU32(totalSize - 8);
    writeString("WAVE");
    writeString("fmt ");
    writeU32(isFloat ? 18 : 16);
    writeU16(isFloat ? 3 : 1);
    writeU16(channels);
    writeU32(sampleRate);
    writeU32(sampleRate * channels * bytesPerSample);
    writeU16(channels * bytesPerSample);
    writeU16(bitDepth);
    if (isFloat) {
      writeU16(0);
      writeString("fact");
      writeU32(4);
      writeU32(frames);
    }
    writeString("data");
    writeU32(dataSize);

    const channelData = [];
    for (let c = 0; c < channels; c += 1) channelData.push(buffer.getChannelData(c));
    const blockSize = 32768;
    for (let frame = 0; frame < frames; frame += 1) {
      for (let c = 0; c < channels; c += 1) {
        const sample = Math.max(-1, Math.min(1, channelData[c][frame] || 0));
        if (isFloat) {
          view.setFloat32(offset, sample, true);
          offset += 4;
        } else if (bitDepth === 16) {
          const value = Math.max(-32768, Math.min(32767, Math.round(sample < 0 ? sample * 32768 : sample * 32767)));
          view.setInt16(offset, value, true);
          offset += 2;
        } else {
          let value = Math.round(sample < 0 ? sample * 0x800000 : sample * 0x7fffff);
          value = Math.max(-0x800000, Math.min(0x7fffff, value));
          if (value < 0) value += 0x1000000;
          bytes[offset] = value & 0xff;
          bytes[offset + 1] = (value >> 8) & 0xff;
          bytes[offset + 2] = (value >> 16) & 0xff;
          offset += 3;
        }
      }
      if ((frame + 1) % blockSize === 0) {
        if (onProgress) onProgress((frame + 1) / frames);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    if (onProgress) onProgress(1);
    return new Blob([output], { type: "audio/wav" });
  }

  async function encodeLossy(buffer, formatKey, options, onProgress) {
    const definition = OUTPUT_FORMATS[formatKey];
    const wasmPath = formatKey === "mp3" ? "/assets/audio/mp3.wasm" : "/assets/audio/ogg.wasm";
    const encoder = await getEncoder(definition.mime, wasmPath);
    const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
    const config = { channels, sampleRate: buffer.sampleRate };
    if (formatKey === "mp3") config.bitrate = options.quality;
    else config.vbrQuality = options.quality;
    encoder.configure(config);
    const chunks = [];
    const totalFrames = buffer.length;
    const chunkFrames = 65536;
    for (let start = 0; start < totalFrames; start += chunkFrames) {
      const end = Math.min(totalFrames, start + chunkFrames);
      const encoded = encoder.encode(channelSlices(buffer, start, end));
      if (encoded && encoded.length) chunks.push(encoded.slice());
      if (onProgress) onProgress(end / totalFrames);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const tail = encoder.finalize();
    if (tail && tail.length) chunks.push(tail.slice());
    return new Blob([concatChunks(chunks)], { type: definition.mime });
  }

  async function loadFlacEncoder() {
    if (!flacLoader) {
      flacLoader = import("/assets/flac/flac-encode.js")
        .then((module) => module.default)
        .catch((error) => {
          flacLoader = null;
          throw new Error("FLAC 编码器加载失败：" + (error?.message || "未知错误"));
        });
    }
    return flacLoader;
  }

  async function encodeFlac(buffer, options, onProgress) {
    const flac = await loadFlacEncoder();
    const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
    const encoder = await flac({
      sampleRate: buffer.sampleRate,
      channels,
      bitDepth: options.quality === 24 ? 24 : 16,
      compression: 5
    });
    const chunks = [];
    try {
      const totalFrames = buffer.length;
      const chunkFrames = 65536;
      for (let start = 0; start < totalFrames; start += chunkFrames) {
        const end = Math.min(totalFrames, start + chunkFrames);
        const encoded = encoder.encode(channelSlices(buffer, start, end));
        if (encoded && encoded.length) chunks.push(encoded.slice());
        if (onProgress) onProgress(end / totalFrames);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      const tail = encoder.flush();
      if (tail && tail.length) chunks.push(tail.slice());
      const head = typeof encoder.head === "function" ? encoder.head() : null;
      const output = concatChunks(chunks);
      if (head && head.length >= 42 && output.length >= 42) output.set(head.subarray(0, 42), 0);
      return new Blob([output], { type: "audio/flac" });
    } finally {
      try { encoder.free?.(); } catch {}
    }
  }

  async function encodeByFormat(buffer, options, onProgress) {
    if (options.format === "wav") return encodeWav(buffer, options.quality, onProgress);
    if (options.format === "flac") return encodeFlac(buffer, options, onProgress);
    return encodeLossy(buffer, options.format, options, onProgress);
  }

  function statusText(item) {
    if (item.status === "pending") return "等待转换";
    if (item.status === "converting") return `正在转换 ${Math.round(item.progress * 100)}%`;
    if (item.status === "done") return `已完成 · ${formatBytes(item.blob.size)}`;
    return `失败：${item.error || "无法解码"}`;
  }

  function rowHtml(item) {
    const progress = Math.round((item.status === "done" ? 1 : item.progress || 0) * 100);
    const format = item.format || currentFormatKey();
    const definition = OUTPUT_FORMATS[format] || OUTPUT_FORMATS.wav;
    const statusClass = item.status === "done" ? " is-done" : item.status === "error" ? " is-error" : "";
    return `<div class="converter-item" data-convert-id="${item.id}">
      <span class="converter-file-icon">${icon("music")}</span>
      <div class="converter-copy">
        <strong title="${esc(item.file.name)}">${esc(item.file.name)}</strong>
        <small>源文件 ${formatBytes(item.file.size)} · 输出 ${definition.label} · ${esc(itemSpec(item))}</small>
        <div class="converter-progress"><span style="width:${progress}%"></span></div>
        <small class="converter-status${statusClass}">${esc(statusText(item))}</small>
      </div>
      <div class="converter-item-actions">
        <button class="ghost-button" type="button" data-convert-download ${item.status === "done" ? "" : "hidden"}>下载 ${definition.label}</button>
        <button class="mini-icon" type="button" data-convert-remove aria-label="移除文件" title="移除文件" ${item.status === "converting" ? "disabled" : ""}>${icon("close")}</button>
      </div>
    </div>`;
  }

  function renderList() {
    const list = root?.querySelector("#convertList");
    if (!list) return;
    if (!files.length) {
      list.innerHTML = `<p class="converter-empty">还没有添加音频文件。选择一个文件即可单曲转换，一次选择多个文件会加入批量列表。</p>`;
    } else {
      list.innerHTML = files.map(rowHtml).join("");
    }
  }

  function updateProgress(item) {
    const row = root?.querySelector(`[data-convert-id="${item.id}"]`);
    if (!row) return;
    const bar = row.querySelector(".converter-progress span");
    if (bar) bar.style.width = `${Math.round(item.progress * 100)}%`;
    const status = row.querySelector(".converter-status");
    if (status) status.textContent = statusText(item);
  }

  function updateToolbar() {
    const start = root?.querySelector("#convertStart");
    const downloadAll = root?.querySelector("#convertDownloadAll");
    const clear = root?.querySelector("#convertClear");
    const summary = root?.querySelector("#convertSummary");
    if (!start) return;
    const pending = files.filter((item) => item.status === "pending" || item.status === "error").length;
    const done = files.filter((item) => item.status === "done").length;
    start.disabled = running || pending === 0;
    start.textContent = running ? "转换中…" : "开始转换";
    if (downloadAll) downloadAll.disabled = running || done === 0;
    if (clear) clear.disabled = running || files.length === 0;
    if (summary) {
      summary.textContent = files.length
        ? `共 ${files.length} 个文件 · 已完成 ${done} 个${pending ? ` · 待转换 ${pending} 个` : ""}`
        : "还没有添加文件";
    }
  }

  async function convertItem(item) {
    const settings = currentSettings();
    item.format = settings.format;
    item.sampleRate = settings.sampleRate;
    item.quality = settings.quality;
    item.status = "converting";
    item.progress = 0.02;
    item.error = "";
    renderList();
    updateToolbar();
    try {
      const buffer = await decodeAudio(await item.file.arrayBuffer(), settings.sampleRate);
      item.progress = 0.28;
      updateProgress(item);
      await new Promise((resolve) => setTimeout(resolve, 0));
      const blob = await encodeByFormat(buffer, settings, (ratio) => {
        item.progress = 0.28 + ratio * 0.72;
        updateProgress(item);
      });
      if (item.url) URL.revokeObjectURL(item.url);
      item.blob = blob;
      item.url = URL.createObjectURL(blob);
      item.outName = outputName(item.file.name, settings.format);
      item.status = "done";
      item.progress = 1;
    } catch (error) {
      item.status = "error";
      item.error = error?.message || "文件无法解码或编码失败";
      item.progress = 0;
    }
    renderList();
    updateToolbar();
  }

  async function startConversion() {
    if (running) return;
    const jobs = files.filter((item) => item.status === "pending" || item.status === "error");
    if (!jobs.length) return;
    running = true;
    updateToolbar();
    for (const item of jobs) {
      if (!files.includes(item)) continue;
      await convertItem(item);
    }
    running = false;
    renderList();
    updateToolbar();
  }

  function triggerDownload(item) {
    if (!item.url || !files.includes(item)) return;
    const link = document.createElement("a");
    link.href = item.url;
    link.download = item.outName || outputName(item.file.name, item.format || currentFormatKey());
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function downloadAll() {
    if (downloadTimers.size) return;
    const done = files.filter((item) => item.status === "done" && item.url);
    done.forEach((item, index) => {
      const timer = setTimeout(() => {
        downloadTimers.delete(timer);
        if (files.includes(item) && item.status === "done") triggerDownload(item);
      }, index * 350);
      downloadTimers.set(timer, item);
    });
  }

  function cancelDownloadTimers() {
    for (const timer of downloadTimers.keys()) clearTimeout(timer);
    downloadTimers.clear();
  }

  function removeItem(id) {
    const index = files.findIndex((item) => item.id === id);
    if (index < 0) return;
    const item = files[index];
    if (item.status === "converting") return;
    if (item.url) URL.revokeObjectURL(item.url);
    item.url = "";
    files.splice(index, 1);
    renderList();
    updateToolbar();
  }

  function clearFiles() {
    if (running) return;
    cancelDownloadTimers();
    files.forEach((item) => {
      if (item.url) URL.revokeObjectURL(item.url);
      item.url = "";
    });
    files.length = 0;
    renderList();
    updateToolbar();
  }

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []).filter(Boolean);
    if (!incoming.length) return;
    incoming.forEach((file) => {
      files.push({
        id: `${Date.now()}-${nextId++}`,
        file,
        status: "pending",
        progress: 0,
        error: "",
        blob: null,
        url: "",
        outName: "",
        format: "",
        sampleRate: 0,
        quality: 0
      });
    });
    renderList();
    updateToolbar();
  }

  function renderOptions() {
    const formatSelect = root?.querySelector("#convertFormat");
    const formatKey = formatSelect && OUTPUT_FORMATS[formatSelect.value] ? formatSelect.value : "wav";
    const definition = OUTPUT_FORMATS[formatKey];
    selectedFormat = formatKey;
    const rateSelect = root?.querySelector("#convertSampleRate");
    if (rateSelect) {
      const previous = Number(rateSelect.value);
      const next = definition.rates.includes(previous) ? previous : definition.rates[0];
      rateSelect.innerHTML = definition.rates
        .map((rate) => `<option value="${rate}">${rate} Hz${rate === 44100 ? "（CD）" : ""}</option>`)
        .join("");
      rateSelect.value = String(next);
    }
    const qualityLabelNode = root?.querySelector("#convertQualityLabel");
    if (qualityLabelNode) qualityLabelNode.textContent = definition.qualityLabel;
    const qualitySelect = root?.querySelector("#convertQuality");
    if (qualitySelect) {
      const previous = Number(qualitySelect.value);
      const next = definition.qualities.some((item) => item.value === previous)
        ? previous
        : definition.qualities[0].value;
      qualitySelect.innerHTML = definition.qualities
        .map((item) => `<option value="${item.value}">${esc(item.label)}</option>`)
        .join("");
      qualitySelect.value = String(next);
    }
    const tag = root?.querySelector("#convertFormatTag");
    if (tag) tag.textContent = `输出格式：${definition.label}`;
  }

  const PAGE_HTML = `<div class="page-inner converter-page">
    <div class="page-head">
      <div>
        <p class="eyebrow">LOCAL AUDIO CONVERTER / MULTI FORMAT</p>
        <h1>音频转码</h1>
        <p class="sub">在浏览器本地把音频转换成 WAV、MP3、FLAC 或 OGG，支持单曲和批量转换，不上传文件，也不播放声音。</p>
      </div>
      <span class="date-chip">纯本地处理</span>
    </div>
    <section class="converter-panel">
      <div class="converter-settings">
        <label class="converter-field"><span>输出格式</span>
          <select id="convertFormat">
            <option value="wav">WAV</option>
            <option value="mp3">MP3</option>
            <option value="flac">FLAC</option>
            <option value="ogg">OGG（Vorbis）</option>
          </select>
        </label>
        <label class="converter-field"><span>采样率</span>
          <select id="convertSampleRate"></select>
        </label>
        <label class="converter-field"><span id="convertQualityLabel">位深</span>
          <select id="convertQuality"></select>
        </label>
        <span class="converter-format-tag" id="convertFormatTag">输出格式：WAV</span>
      </div>
      <div class="converter-drop" id="convertDrop" role="button" tabindex="0">
        <span class="converter-drop-icon">${icon("switch")}</span>
        <strong>选择或拖拽音频文件</strong>
        <p>输入支持浏览器可以解码的 MP3、FLAC、WAV、M4A、AAC、OGG、OPUS 等格式；输出支持 WAV、MP3、FLAC、OGG。一次选择一个文件是单曲转换，一次选择多个文件会加入批量队列。</p>
        <button class="primary-button" id="convertPick" type="button">选择音频文件</button>
        <input id="convertFileInput" type="file" accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.webm" multiple hidden />
      </div>
      <div class="converter-toolbar">
        <button class="primary-button" id="convertStart" type="button" disabled>开始转换</button>
        <button class="ghost-button" id="convertDownloadAll" type="button" disabled>下载全部</button>
        <button class="ghost-button" id="convertClear" type="button" disabled>清空列表</button>
        <span class="converter-summary" id="convertSummary">还没有添加文件</span>
      </div>
      <div class="converter-list" id="convertList"></div>
      <p class="converter-note">转换只在浏览器本地完成：使用 OfflineAudioContext 解码并按目标采样率重采样，再调用内置的 WAV、LAME MP3、libFLAC 或 Ogg Vorbis 编码器输出文件，不会播放声音，也不会把文件发送到服务器。WAV / FLAC 是无损格式，MP3 / OGG 是有损格式；有损格式转成无损格式不会提升音质。</p>
    </section>
  </div>`;

  function render(container) {
    if (!container) return;
    root = container;
    container.innerHTML = PAGE_HTML;
    const pick = container.querySelector("#convertPick");
    const input = container.querySelector("#convertFileInput");
    const drop = container.querySelector("#convertDrop");
    const start = container.querySelector("#convertStart");
    const downloadAllButton = container.querySelector("#convertDownloadAll");
    const clearButton = container.querySelector("#convertClear");
    const list = container.querySelector("#convertList");
    const formatSelect = container.querySelector("#convertFormat");
    const rateSelect = container.querySelector("#convertSampleRate");
    const qualitySelect = container.querySelector("#convertQuality");

    if (formatSelect) formatSelect.value = selectedFormat;
    renderOptions();

    pick?.addEventListener("click", (event) => {
      event.stopPropagation();
      input?.click();
    });
    drop?.addEventListener("click", (event) => {
      if (event.target.closest("button, input")) return;
      input?.click();
    });
    drop?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        input?.click();
      }
    });
    input?.addEventListener("change", () => {
      addFiles(input.files);
      input.value = "";
    });
    ["dragenter", "dragover"].forEach((name) => {
      drop?.addEventListener(name, (event) => {
        event.preventDefault();
        drop.classList.add("is-drag");
      });
    });
    drop?.addEventListener("dragleave", () => drop.classList.remove("is-drag"));
    drop?.addEventListener("drop", (event) => {
      event.preventDefault();
      drop.classList.remove("is-drag");
      addFiles(event.dataTransfer?.files);
    });
    start?.addEventListener("click", () => startConversion());
    downloadAllButton?.addEventListener("click", () => downloadAll());
    clearButton?.addEventListener("click", () => clearFiles());
    list?.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-convert-remove]");
      if (remove) {
        const row = remove.closest("[data-convert-id]");
        if (row) removeItem(row.dataset.convertId);
        return;
      }
      const download = event.target.closest("[data-convert-download]");
      if (download) {
        const row = download.closest("[data-convert-id]");
        const item = files.find((entry) => entry.id === row?.dataset.convertId);
        if (item) triggerDownload(item);
      }
    });
    formatSelect?.addEventListener("change", () => {
      renderOptions();
      renderList();
    });
    rateSelect?.addEventListener("change", () => {
      renderList();
    });
    qualitySelect?.addEventListener("change", () => {
      renderList();
    });

    renderList();
    updateToolbar();
  }

  window.ShengyuConverter = {
    render,
    _encodeWav: encodeWav,
    _decodeAudio: decodeAudio,
    _outputName: outputName
  };
})();
