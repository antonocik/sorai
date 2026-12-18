import { useVideoPlayer, VideoView } from 'expo-video';
import { View } from 'react-native';

export const VideoPlayer = ({
  uri,
  aspectRatio = 16 / 9,
  loop = false,
}: {
  uri: string;
  aspectRatio?: number;
  loop?: boolean;
}) => {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = loop;
    instance.muted = true;
  });

  return (
    <View className="mt-3 overflow-hidden rounded-2xl border border-border bg-black">
      <VideoView
        player={player}
        style={{ width: '100%', aspectRatio }}
        contentFit="contain"
        nativeControls
        allowsPictureInPicture
      />
    </View>
  );
};
