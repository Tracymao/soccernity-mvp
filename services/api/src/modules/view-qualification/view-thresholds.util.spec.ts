import { baselineRequiredSeconds, classifyPostMedia, contestRequiredSeconds, postMediaFacts } from './view-thresholds.util';

describe('classifyPostMedia', () => {
  it('video by extension (query and fragment ignored), photo for other media, text for none', () => {
    expect(classifyPostMedia([])).toBe('text');
    expect(classifyPostMedia(['https://x.test/a.jpg'])).toBe('photo');
    expect(classifyPostMedia(['https://x.test/a.MP4?sig=1#t=2'])).toBe('video');
    expect(classifyPostMedia(['https://x.test/a.jpg', 'https://x.test/b.webm'])).toBe('video');
    expect(classifyPostMedia(['/relative/clip.mov'])).toBe('video');
    expect(classifyPostMedia(['https://x.test/no-extension'])).toBe('photo');
  });
});

describe('baseline view thresholds (spec 9c)', () => {
  it('photo and text-only: 3 seconds', () => {
    expect(baselineRequiredSeconds('photo', undefined)).toBe(3);
    expect(baselineRequiredSeconds('text', undefined)).toBe(3);
    expect(baselineRequiredSeconds('photo', 500)).toBe(3); // a claimed length is irrelevant to a photo
  });

  it('video shorter than 60 seconds: the full length', () => {
    expect(baselineRequiredSeconds('video', 12)).toBe(12);
    expect(baselineRequiredSeconds('video', 59.5)).toBe(59.5);
  });

  it('video of 60 seconds or more: 60 seconds', () => {
    expect(baselineRequiredSeconds('video', 60)).toBe(60);
    expect(baselineRequiredSeconds('video', 600)).toBe(60);
  });

  it('a video with no stored length needs the full 60 seconds, never an instant view', () => {
    expect(baselineRequiredSeconds('video', undefined)).toBe(60);
    expect(baselineRequiredSeconds('video', null)).toBe(60);
  });

  it('the 1 second floor applies only to a video the server knows is very short', () => {
    expect(baselineRequiredSeconds('video', 0.5)).toBe(1);
  });
});

describe('contest view thresholds (spec 9c)', () => {
  it('photo: 5 seconds, whatever the weekly limit', () => {
    expect(contestRequiredSeconds('photo', undefined, 30)).toBe(5);
    expect(contestRequiredSeconds('photo', undefined, 3)).toBe(5);
  });

  it('text-only: the photo rule (5 seconds) - the spec states nothing, this is the adopted default', () => {
    expect(contestRequiredSeconds('text', undefined, 30)).toBe(5);
  });

  it('video: min(video length, the weekly limit L)', () => {
    expect(contestRequiredSeconds('video', 20, 30)).toBe(20); // shorter than L: watch it all
    expect(contestRequiredSeconds('video', 90, 30)).toBe(30); // longer than L: L seconds
    expect(contestRequiredSeconds('video', 30, 30)).toBe(30);
  });

  it('a video with no stored length needs the whole weekly limit L', () => {
    expect(contestRequiredSeconds('video', undefined, 45)).toBe(45);
    expect(contestRequiredSeconds('video', null, 45)).toBe(45);
  });

  it('the 1 second floor applies only to a video the server knows is very short', () => {
    expect(contestRequiredSeconds('video', 0.4, 45)).toBe(1);
  });
});

describe('postMediaFacts (the server is the source of kind and length)', () => {
  it('uses the stored rows: kind video with the stored length', () => {
    expect(postMediaFacts([{ kind: 'video', durationSeconds: 61.2 }], ['https://x.test/a'])).toEqual({
      kind: 'video',
      serverDurationSeconds: 61.2,
    });
  });

  it('the stored kind beats the extension guess in both directions', () => {
    expect(postMediaFacts([{ kind: 'image', durationSeconds: null }], ['https://x.test/a.mp4']).kind).toBe('photo');
    expect(postMediaFacts([{ kind: 'video', durationSeconds: 5 }], ['https://x.test/a.jpg']).kind).toBe('video');
  });

  it('a post with no stored rows falls back to the extension guess and has no known length', () => {
    expect(postMediaFacts([], ['https://x.test/a.mp4'])).toEqual({ kind: 'video', serverDurationSeconds: null });
    expect(postMediaFacts(undefined, [])).toEqual({ kind: 'text', serverDurationSeconds: null });
  });

  it('several videos: the longest stored length; any video without a usable length makes it unknown', () => {
    expect(postMediaFacts([{ kind: 'video', durationSeconds: 10 }, { kind: 'video', durationSeconds: 40 }], []).serverDurationSeconds).toBe(40);
    expect(postMediaFacts([{ kind: 'video', durationSeconds: 10 }, { kind: 'video', durationSeconds: null }], []).serverDurationSeconds).toBeNull();
    expect(postMediaFacts([{ kind: 'video', durationSeconds: 0 }], []).serverDurationSeconds).toBeNull();
  });
});
