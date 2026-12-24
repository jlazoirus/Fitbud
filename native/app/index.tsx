import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useEntry } from '../src/navigation/entry';
import { LoadingScreen, PendingScreen } from '../src/navigation/EntryScreens';
import { BrandMark, Button, Screen, Text, spacing } from '../src/ui';

/** Puerta de entrada: todo lo que deja de estar permitido vuelve aquí. */
export default function EntryScreen() {
  const { destination } = useEntry();
  switch (destination) {
    case 'loading':
      return <LoadingScreen />;
    case 'auth':
      return <Redirect href="/iniciar-sesion" />;
    case 'app':
      return <Redirect href="/hoy" />;
    case 'unavailable':
    case 'onboarding':
    case 'consent':
      return <PendingScreen key={destination} reason={destination} />;
    case 'welcome':
      return <WelcomeScreen />;
  }
}

function WelcomeScreen() {
  return (
    <Screen contentStyle={styles.content}>
      <View accessible accessibilityRole="image" accessibilityLabel="Evolv">
        <BrandMark size={104} />
      </View>
      <View style={styles.message}>
        <Text variant="display">Tu mejor versión,{'\n'}un día a la vez.</Text>
        <Text>Nutrición y entrenamiento para tu día a día.</Text>
        <Text tone="muted">Estamos preparando tu experiencia en el teléfono.</Text>
      </View>
      <Button label="Iniciar sesión" fullWidth onPress={() => router.push('/iniciar-sesion')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', gap: spacing.xxl },
  message: { gap: spacing.md },
});
