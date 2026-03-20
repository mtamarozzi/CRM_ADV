import { Series } from 'remotion';
import { ScreenSlide } from './ScreenSlide';

export const WalkthroughComposition = ({ screens }) => {
  return (
    <Series>
      {screens.map((screen) => (
        <Series.Sequence key={screen.id} durationInFrames={screen.duration * 30}>
          <ScreenSlide
            imagePath={require(`../public/${screen.imagePath}`)}
            title={screen.title}
            description={screen.description}
            duration={screen.duration}
          />
        </Series.Sequence>
      ))}
    </Series>
  );
};
