// The ambience mix, kept apart from AudioSystem.js so a Node test can read the same numbers the game uses.
// The river runs along x == z; riverMix is 1 on the bank and 0 beyond 22 units from it. Both bed files are
// mastered to -24 LUFS (assets/audio/levels.json), so these gains alone set the balance: at riverMix 0.5 the
// forest is 0.45 and the river 0.40, about 1 dB apart.
export const RIVER_REACH = 22;
export const riverMixAt = (x, z) => Math.max(0, 1 - Math.abs(x - z) / Math.SQRT2 / RIVER_REACH);
export const riverGain = (riverMix) => 0.1 + riverMix * 0.6;
export const forestGain = (riverMix) => 0.55 - riverMix * 0.2;

// Birds over the forest: one call every 3 s on average, quiet when the forest file is playing (the file
// has its own birdless texture; the calls sit on top), a little louder over the synthesized wind bed.
export const BIRD_PER_SECOND = 1 / 3;
export const BIRD_GAIN_FILE = 0.03;
export const BIRD_GAIN_SYNTH = 0.05;
export const birdDue = (dt, rand = Math.random()) => rand < dt * BIRD_PER_SECOND;
