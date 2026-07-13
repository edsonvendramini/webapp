import * as db from './db.js';

let audioCtx = null;
let customBuffer = null;

function getCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
  }
  return audioCtx;
}

export function hasCustomSound() {
  return customBuffer !== null;
}

export async function loadCustomSoundFromDb() {
  const file = await db.getSetting('metronomeClickSound');
  if (file) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const ctx = getCtx();
      customBuffer = await ctx.decodeAudioData(arrayBuffer);
    } catch (err) {
      customBuffer = null;
    }
  } else {
    customBuffer = null;
  }
}

export async function setCustomSound(file) {
  const arrayBuffer = await file.arrayBuffer();
  const ctx = getCtx();
  const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  await db.setSetting('metronomeClickSound', file);
  customBuffer = decoded;
}

export async function clearCustomSound() {
  await db.setSetting('metronomeClickSound', null);
  customBuffer = null;
}

export function playClick() {
  const ctx = getCtx();
  if (ctx.state === 'suspended') ctx.resume();

  if (customBuffer) {
    const source = ctx.createBufferSource();
    source.buffer = customBuffer;
    source.connect(ctx.destination);
    source.start();
    return;
  }

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 1000;
  gain.gain.setValueAtTime(0.3, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.05);
}
