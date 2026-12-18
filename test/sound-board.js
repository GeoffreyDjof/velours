'use strict';

const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

function soundBoard() {
  const outputs = [];
  let context, schedule;
  const gains = [];
  const destination = {};
  const connect = function (next) {
    (this.next ??= []).push(next);
    return next;
  };
  function routes(node, path = []) {
    if (node === destination) return [path];
    return node.next.flatMap((next) => routes(next, [...path, node]));
  }
  class AudioContext {
    constructor() { context = this; }
    currentTime = 0;
    sampleRate = 24000;
    destination = destination;
    resume() {}
    suspend() {}
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { sampleRate, getChannelData: (ch) => data[ch] };
    }
    createConvolver() { return { connect }; }
    createStereoPanner() { return { connect, pan: {} }; }
    createGain() {
      const node = { connect, gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime(v) { this.value = v; } } };
      gains.push(node);
      return node;
    }
    createBufferSource() {
      return {
        connect, playbackRate: {},
        start() {
          outputs.push(...routes(this));
        },
      };
    }
  }
  const window = { AudioContext };
  runInNewContext(readFileSync('src/sound.js', 'utf8'), {
    window, AudioContext, setTimeout() {}, clearTimeout() {}, setInterval(fn) { schedule = fn; },
  });
  window.audio.unlock();
  // Les trois premiers gains sont les bus créés par unlock(), avant les sources.
  const [master, chimes, mix] = gains;
  return { audio: window.audio, outputs, master, chimes, mix, routes, context, schedule };
}

module.exports = soundBoard;
