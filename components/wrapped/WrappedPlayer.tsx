/** The Wrapped slides, played as a story that ends in the card to share. */

import { useMemo } from 'react';

import { StoryPlayer } from '@/components/story/StoryPlayer';
import { ShareActions, useShareCard } from './ShareCard';
import { buildSlides, FILL, Slide, type Story } from './slides';

export function WrappedPlayer({ story, label, onClose }: { story: Story; label: string; onClose: () => void }) {
  const { cardRef, share, sharing } = useShareCard(story.d);
  const slides = useMemo(() => buildSlides(story), [story]);
  return (
    <StoryPlayer
      count={slides.length}
      label={() => label}
      closeLabel="Close Wrapped"
      filled={i => !!FILL[slides[i]]}
      footer={i => i === slides.length - 1 && <ShareActions onShare={share} sharing={sharing} onDone={onClose} />}
      onClose={onClose}
    >
      {i => <Slide kind={slides[i]} story={story} cardRef={cardRef} />}
    </StoryPlayer>
  );
}
