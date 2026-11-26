// The big files a few tools need (a model, a runtime, a language), served by Fundus itself under
// /models/ and fetched only when such a tool is first used. Nothing here is ever fetched from anywhere
// else by the page: scripts/models.mjs gathers the files at build time (from node_modules, or from
// Hugging Face at a pinned revision, checked by SHA-256) into models/, which the server serves.
//
// Each path carries a version or a hash, so a file at a path never changes and is cached for a year.
// `bytes` is the file's size, `sent` about what goes over the wire (brotli, for what compresses).
// Plain JavaScript, shared by the page, the server's tests and the build script.

/**
 * @typedef {object} ModelFile
 * @property {string} path    where Fundus serves it
 * @property {string} from    `npm:<path in node_modules>` or an https URL at a pinned revision
 * @property {number} bytes
 * @property {number} sent    about the bytes a download moves
 * @property {string} sha256
 * @property {boolean} [br]   brotli-compressed at build (served with content-encoding)
 */

const HF = 'https://huggingface.co';

/** @type {Record<string, ModelFile[]>} */
export const PACKS = {
  // ONNX Runtime Web on WebAssembly (threads where the page is cross-origin isolated). MIT.
  ort: [
    { path: '/models/ort-1.31.1/ort-wasm-simd-threaded.mjs', from: 'npm:onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', bytes: 24738, sent: 8138, sha256: '30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3', br: true },
    { path: '/models/ort-1.31.1/ort-wasm-simd-threaded.wasm', from: 'npm:onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', bytes: 14848852, sent: 2449236, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d', br: true },
  ],
  // ormbg, background removal (ISNet trained on synthetic data), fp16, 1024 × 1024. Apache-2.0.
  ormbg: [
    { path: '/models/ormbg-fp16-06e4236d.onnx', from: `${HF}/onnx-community/ormbg-ONNX/resolve/034e2d884afbab897e10e78fc5bb566b29533fd6/onnx/model_fp16.onnx`, bytes: 88117930, sent: 88117930, sha256: '06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57' },
  ],
  // Real-ESRGAN general x4v3 (SRVGGNetCompact), 128 × 128 in, 512 × 512 out. BSD-3-Clause.
  esrgan: [
    { path: '/models/realesrgan-x4v3-83adcbbe.onnx', from: `${HF}/tamnvcc/Real-ESRGAN-General-x4v3_float/resolve/5d54986bf904e8d88e3b0a26957ff40e3af7463c/onnx/model.onnx`, bytes: 4876654, sent: 4876654, sha256: '83adcbbe5f96dc323c839abef6ca540e719bbdbd4c1bc91ffc7526f83073bedf' },
  ],
  // Tesseract (tesseract.js 7 and its SIMD LSTM core) with English and German, best_int. Apache-2.0.
  tesseract: [
    { path: '/models/tesseract-7.0.0/worker.min.js', from: 'npm:tesseract.js/dist/worker.min.js', bytes: 111307, sent: 27550, sha256: '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d', br: true },
    { path: '/models/tesseract-7.0.0/tesseract-core-simd-lstm.wasm.js', from: 'npm:tesseract.js-core/tesseract-core-simd-lstm.wasm.js', bytes: 3899472, sent: 1121440, sha256: 'c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38', br: true },
    { path: '/models/tessdata-4.0.0-best-int/eng.traineddata.gz', from: 'npm:@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', bytes: 2952873, sent: 2952873, sha256: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91' },
    { path: '/models/tessdata-4.0.0-best-int/deu.traineddata.gz', from: 'npm:@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz', bytes: 1333102, sent: 1333102, sha256: '306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b' },
  ],
};

/** The packs each tool needs, by tool id. */
export const NEEDS = {
  cutout: ['ort', 'ormbg'],
  upscale: ['ort', 'esrgan'],
  ocr: ['tesseract'],
};

/** Every file a tool needs. */
export const filesFor = (/** @type {string} */ tool) => (NEEDS[/** @type {keyof typeof NEEDS} */ (tool)] ?? []).flatMap((pack) => PACKS[/** @type {keyof typeof PACKS} */ (pack)]);

/** A file by its path. */
export const fileAt = (/** @type {string} */ path) => Object.values(PACKS).flat().find((f) => f.path === path);
