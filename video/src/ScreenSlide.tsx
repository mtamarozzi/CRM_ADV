import { Sequence, useCurrentFrame, useVideoConfig, spring, interpolate } from 'remotion';

export const ScreenSlide = ({ imagePath, title, description, duration }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const opacity = interpolate(frame, [0, 15, duration * fps - 15, duration * fps], [0, 1, 1, 0]);
  const scale = spring({
    frame,
    fps,
    from: 1,
    to: 1.05,
    durationInFrames: duration * fps,
  });

  return (
    <div style={{ flex: 1, backgroundColor: 'white', position: 'relative', overflow: 'hidden' }}>
      <img
        src={imagePath}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `scale(${scale})`,
          opacity,
        }}
      />
      <div style={{
        position: 'absolute',
        bottom: 100,
        left: 100,
        color: 'white',
        textShadow: '0 4px 10px rgba(0,0,0,0.5)',
        fontFamily: 'Inter, sans-serif'
      }}>
        <h1 style={{ fontSize: '4rem', fontWeight: 800 }}>{title}</h1>
        <p style={{ fontSize: '2rem', maxWidth: '800px' }}>{description}</p>
      </div>
    </div>
  );
};
