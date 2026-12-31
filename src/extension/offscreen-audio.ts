const WORKLET_PROCESSOR_NAME = 'tinysub-passthrough-processor';

interface ChromeTabAudioConstraint {
  readonly mandatory: {
    readonly chromeMediaSource: 'tab';
    readonly chromeMediaSourceId: string;
  };
}

export interface ActiveTabAudioCapture {
  readonly tabId: number;
  readonly sampleRate: number;
  readonly close: () => void;
}

export async function openTabAudioCapture(
  tabId: number,
  streamId: string,
  onSamples: (samples: Float32Array) => void,
): Promise<ActiveTabAudioCapture> {
  const audioConstraint: ChromeTabAudioConstraint = {
    mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId },
  };
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: audioConstraint as unknown as MediaTrackConstraints,
    video: false,
  });

  const audioContext = new AudioContext();
  await audioContext.audioWorklet.addModule(chrome.runtime.getURL('pcm-passthrough.worklet.js'));

  const source = audioContext.createMediaStreamSource(stream);
  const workletNode = new AudioWorkletNode(audioContext, WORKLET_PROCESSOR_NAME);

  // Giữ kết nối tới destination để người dùng vẫn nghe tiếng video bình thường.
  source.connect(audioContext.destination);
  source.connect(workletNode);

  workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
    onSamples(event.data);
  };

  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }

  let closed = false;
  return {
    tabId,
    sampleRate: audioContext.sampleRate,
    close: () => {
      if (closed) return;
      closed = true;
      workletNode.port.onmessage = null;
      workletNode.disconnect();
      source.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      void audioContext.close().catch((error: unknown) => {
        console.warn('TinySub AudioContext close warning:', error);
      });
    },
  };
}
