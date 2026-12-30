// Soft generated chords. They get quieter while the narrator speaks.
const CHORDS = [[220, 277, 330], [196, 247, 294], [175, 220, 262], [196, 247, 330]];

export function startMusic(audio, out) {
  const volume = audio.createGain();
  volume.gain.value = 0.08;
  volume.connect(out);
  let step = 0;
  const play = () => {
    const now = audio.currentTime;
    for (const frequency of CHORDS[step++ % CHORDS.length]) {
      const tone = audio.createOscillator(), fade = audio.createGain();
      tone.frequency.value = frequency;
      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(0.3, now + 0.8);
      fade.gain.linearRampToValueAtTime(0, now + 3);
      tone.connect(fade).connect(volume);
      tone.start(now);
      tone.stop(now + 3);
    }
  };
  play();
  const timer = setInterval(play, 2400);
  return {
    duck: (speaking) => volume.gain.setTargetAtTime(speaking ? 0.03 : 0.1, audio.currentTime, 0.2),
    stop: () => clearInterval(timer)
  };
}
