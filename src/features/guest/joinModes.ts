/** How someone without an account can join a call: the hearing guest, or an organisation from its booking link. */
export type Mode = 'video' | 'audio' | 'listen';

export const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'video', label: 'Video and audio', hint: 'Be seen and heard.' },
  { value: 'audio', label: 'Audio only', hint: 'Speak and listen, with your camera off.' },
  {
    value: 'listen',
    label: 'Listen only',
    hint: 'Hear the session, with your camera and microphone off.',
  },
];
