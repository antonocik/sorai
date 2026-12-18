import { useRouter } from 'expo-router';
import { Composer } from '@/components/Composer';
import { Screen } from '@/components/ui';

export default function ComposeScreen() {
  const router = useRouter();
  return (
    <Screen padded>
      <Composer
        onCreated={() => {
          router.back();
        }}
      />
    </Screen>
  );
}
