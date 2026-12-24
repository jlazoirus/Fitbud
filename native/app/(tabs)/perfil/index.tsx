import { useEntry } from '../../../src/navigation/entry';
import { SectionPlaceholder } from '../../../src/navigation/SectionPlaceholder';
import { Button } from '../../../src/ui';

export default function PerfilScreen() {
  const { signOut } = useEntry();
  return (
    <SectionPlaceholder title="Perfil" icon="perfil">
      {/* NAT-42 lo integra en la sección Cuenta. */}
      <Button label="Cerrar sesión" variant="secondary" fullWidth onPress={() => void signOut()} />
    </SectionPlaceholder>
  );
}
