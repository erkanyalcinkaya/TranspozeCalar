// Gerçek zamanlı perde kaydırıcı (faz vokoderi, tepe noktası kilitli).
// Hem içerik betiğinde (ScriptProcessor) hem AudioWorklet içinde kullanılır.
class TpzShifter {
  constructor(N = 2048, os = 4) {
    this.N = N; this.os = os; this.step = N / os; this.H = N / 2;
    this.lat = N - this.step; this.rover = this.lat; this.ratio = 1;
    const H = this.H;
    this.inF = new Float32Array(N); this.outF = new Float32Array(N);
    this.acc = new Float64Array(2 * N);
    this.re = new Float64Array(N); this.im = new Float64Array(N);
    this.lastPh = new Float64Array(H + 1); this.sumPh = new Float64Array(H + 1);
    this.ph = new Float64Array(H + 1); this.mag = new Float64Array(H + 1);
    this.sMag = new Float64Array(H + 1); this.sFrq = new Float64Array(H + 1);
    this.src = new Int32Array(H + 1); this.outPh = new Float64Array(H + 1);
    this.pk = new Int32Array(H + 1);
    this.win = new Float64Array(N);
    for (let i = 0; i < N; i++) this.win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const lev = Math.log2(N) | 0; this.rev = new Uint32Array(N);
    for (let i = 0; i < N; i++) { let r = 0, x = i; for (let b = 0; b < lev; b++) { r = (r << 1) | (x & 1); x >>= 1 } this.rev[i] = r }
    this.cs = new Float64Array(N / 2); this.sn = new Float64Array(N / 2);
    for (let i = 0; i < N / 2; i++) { this.cs[i] = Math.cos(2 * Math.PI * i / N); this.sn[i] = -Math.sin(2 * Math.PI * i / N) }
  }
  setRatio(p) { this.ratio = p }
  fft(re, im) {
    const N = this.N, rev = this.rev, cs = this.cs, sn = this.sn;
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
    for (let size = 2; size <= N; size <<= 1) {
      const h = size >> 1, st = N / size;
      for (let i = 0; i < N; i += size) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, tr = re[b] * cs[k] - im[b] * sn[k], ti = re[b] * sn[k] + im[b] * cs[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
  frame() {
    const { N, H, os, step, re, im, win, mag, ph, lastPh, sumPh, sMag, sFrq, src, outPh, pk } = this;
    const p = this.ratio, TAU = 2 * Math.PI, expct = TAU * step / N;
    for (let i = 0; i < N; i++) { re[i] = this.inF[i] * win[i]; im[i] = 0 }
    this.fft(re, im);
    sMag.fill(0); outPh.fill(0); src.fill(-1);
    const tfa = sFrq; // analizdeki gerçek frekans (bin cinsinden)
    for (let k = 0; k <= H; k++) {
      const m = Math.hypot(re[k], im[k]), a = Math.atan2(im[k], re[k]);
      let d = a - lastPh[k]; lastPh[k] = a; d -= k * expct; d -= TAU * Math.round(d / TAU);
      tfa[k] = k + os * d / TAU; mag[k] = m; ph[k] = a;
    }
    let np = 0;
    for (let k = 1; k < H; k++) if (mag[k] > mag[k - 1] && mag[k] >= mag[k + 1]) pk[np++] = k;
    if (np === 0) pk[np++] = 0;
    const done = this.done || (this.done = new Uint8Array(H + 1)); done.fill(0);
    for (let q = 0; q < np; q++) {
      const P = pk[q], lo = q === 0 ? 0 : ((pk[q - 1] + P) >> 1) + 1, hi = q === np - 1 ? H : (P + pk[q + 1]) >> 1;
      const jP = Math.round(P * p), sh = jP - P;
      if (jP < 0 || jP > H) continue;
      if (!done[jP]) { sumPh[jP] += TAU * (tfa[P] * p - jP) / os + jP * expct; done[jP] = 1 }
      const base = sumPh[jP];
      for (let k = lo; k <= hi; k++) {
        const j = k + sh; if (j < 0 || j > H) continue;
        if (src[j] < 0 || mag[k] > mag[src[j]]) { src[j] = k; outPh[j] = base + ph[k] - ph[P] }
        sMag[j] += mag[k];
      }
    }
    for (let k = 0; k <= H; k++) { re[k] = sMag[k] * Math.cos(outPh[k]); im[k] = -sMag[k] * Math.sin(outPh[k]) }
    for (let k = 1; k < H; k++) { re[N - k] = re[k]; im[N - k] = -im[k] }
    this.fft(re, im);
    const g = 1 / (N * 1.5);
    for (let i = 0; i < N; i++) this.acc[i] += re[i] * win[i] * g;
    for (let i = 0; i < step; i++) this.outF[i] = this.acc[i];
    this.acc.copyWithin(0, step); this.acc.fill(0, 2 * N - step);
    this.inF.copyWithin(0, step, N);
  }
  process(inp, out) {
    for (let i = 0; i < inp.length; i++) {
      this.inF[this.rover] = inp[i];
      out[i] = this.outF[this.rover - this.lat];
      if (++this.rover >= this.N) { this.rover = this.lat; this.frame() }
    }
  }
}
