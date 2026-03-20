import { Composition } from 'remotion';
import { WalkthroughComposition } from './WalkthroughComposition';
import screenshotData from '../screens.json';

export const RemotionRoot = () => {
  const fps = 30;
  const totalDuration = screenshotData.screens.reduce((acc, screen) => acc + screen.duration, 0) * fps;

  return (
    <>
      <Composition
        id="WalkthroughComposition"
        component={WalkthroughComposition}
        durationInFrames={totalDuration}
        fps={fps}
        width={1920}
        height={1080}
        defaultProps={{
          screens: screenshotData.screens,
        }}
      />
    </>
  );
};
