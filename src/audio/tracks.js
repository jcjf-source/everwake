// Integrated loudness of the complete MP3s (EBU R128). Leave the masters intact.
// The music bus takes another 1.94 dB off this at the top of the slider.
const TARGET_LUFS = -21;
const track = (name, lufs) => Object.freeze({
  name, file: name + '.mp3', lufs, gain: Math.min(1, 10 ** ((TARGET_LUFS - lufs) / 20)),
});

export const TRACKS = Object.freeze({
  title: track('Awakening of the Deep', -12.6),
  lute: track("The Elder's Lute", -15.3),
  bard: track("The Bard's Oath", -15.6),
  march: track('The Dorian March', -15.3),
  emberwood: track('Emberwood', -15.9),
  drownmoor: track('Drownmoor', -16.6),
  bell: track("The Bell's Last Chime", -17.2),
  presence: track('The Ancient Presence Stirs', -13.2),
  divinity: track('The Forbidden Divinity', -18.5),
  hound: track('Deep Terror', -14.0),
  anvil: track("The Anvil's Roll", -14.9),
});
