import { VideoTimeline, type VideoTimes } from '../domain/video-timeline';
import { findActiveMedia } from './overlay-media';

const TRACKED_EVENTS = [
  'timeupdate',
  'play',
  'playing',
  'pause',
  'waiting',
  'seeking',
  'seeked',
  'ratechange',
] as const;

function currentRate(media: HTMLMediaElement): number {
  const standingStill =
    media.paused || media.seeking || media.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
  return standingStill ? 0 : media.playbackRate;
}

/** Ghi lại vị trí của từng video để biết video ở đâu vào lúc một câu được nói. */
export class OverlayVideoClock {
  private readonly timelines = new WeakMap<HTMLMediaElement, VideoTimeline>();

  constructor() {
    const record = (event: Event): void => {
      if (event.target instanceof HTMLMediaElement) this.record(event.target);
    };
    // Sự kiện của video không nổi lên document nên phải nghe ở pha capture.
    for (const type of TRACKED_EVENTS) document.addEventListener(type, record, { capture: true });
    document.addEventListener(
      'emptied',
      (event) => {
        if (event.target instanceof HTMLMediaElement) this.timelines.get(event.target)?.reset();
      },
      { capture: true },
    );
  }

  timesAt(moments: readonly number[]): VideoTimes {
    const media = findActiveMedia();
    if (!media || !Number.isFinite(media.currentTime)) return { seconds: [], seekable: false };
    const timeline = this.timelines.get(media);
    const seconds = moments.map((at) => timeline?.timeAt(at) ?? media.currentTime);
    return { seconds, seekable: true };
  }

  private record(media: HTMLMediaElement): void {
    const timeline = this.timelines.get(media) ?? new VideoTimeline();
    this.timelines.set(media, timeline);
    timeline.record({ at: Date.now(), currentTime: media.currentTime, rate: currentRate(media) });
  }
}
