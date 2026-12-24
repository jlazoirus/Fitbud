import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button, Text } from '../../ui';
import { AuthFrame, authStyles } from './AuthFrame';
import { noAccountCopy } from './copy';

/** Para quien descarga la app sin cuenta (D-1): informa, sin registro ni enlaces. */
export function NoAccountScreen() {
  const router = useRouter();
  return (
    <AuthFrame title={noAccountCopy.title}>
      <View style={authStyles.form}>
        {noAccountCopy.lines.map((line) => (
          <Text key={line} tone="muted">
            {line}
          </Text>
        ))}
      </View>
      <Button
        label="Iniciar sesión"
        fullWidth
        onPress={() => router.dismissTo('/iniciar-sesion')}
      />
    </AuthFrame>
  );
}
