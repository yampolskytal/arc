# Arcade audio and device volume

Every effect passes through its own envelope and the shared master gain to the [browser’s default Web Audio destination](https://developer.mozilla.org/en-US/docs/Web/API/AudioDestinationNode). The slider ranges from silence to unity gain at 100%. The default is 40%. Arcade mute immediately stops active effects and retains the slider setting. Only the arcade’s enabled flag and volume are saved under `pavel-arcade:sound`.

The browser and operating system control the active output and its media volume. The arcade cannot read the hardware mute switch or system volume. It never selects an output device, overrides audio session policy, or compensates for a quiet output.

On phones, use media volume while sound is playing. Ringer volume can be separate. On iOS, Silent Mode behavior depends on the browser and output route. [WebKit documents differences between Web Audio and media elements](https://bugs.webkit.org/show_bug.cgi?id=252746). Use the arcade mute for predictable silence.

## Physical playback check

1. On desktop Chrome and Safari, Android Chrome and iPhone Safari, start a game with repeated effects such as Star Wars. Keep the arcade slider at 40%.
2. With the same output selected, lower media volume to zero, then raise it gradually. Check for quieter effects, silence at zero and louder effects as volume rises. The arcade slider should stay at 40%.
3. Mute and unmute the tab, site or device output where supported. Check for silence while muted. On iPhone, record Silent Mode behavior separately for the speaker and headphones.
4. With device volume at a comfortable level, try arcade volume at 0%, 25% and 50%. Mute the arcade, refresh and switch games. Confirm mute persists and unmuting restores 50%.
