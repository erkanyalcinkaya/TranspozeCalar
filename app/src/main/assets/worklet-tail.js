
class TpzProcessor extends AudioWorkletProcessor {
  constructor() {
    super(); this.sh = []; this.ratio = 1;
    this.port.onmessage = e => { this.ratio = e.data.ratio; this.sh.forEach(s => s.setRatio(this.ratio)) };
  }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    if (!inp || !inp.length) return true;
    for (let c = 0; c < out.length; c++) {
      const x = inp[c] || inp[0];
      if (Math.abs(this.ratio - 1) < 1e-6) { out[c].set(x); continue }
      if (!this.sh[c]) { this.sh[c] = new TpzShifter(); this.sh[c].setRatio(this.ratio) }
      this.sh[c].process(x, out[c]);
    }
    return true;
  }
}
registerProcessor('tpz-shifter', TpzProcessor);
