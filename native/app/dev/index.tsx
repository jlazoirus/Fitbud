import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BrandLockup,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Icon,
  iconNames,
  ListRow,
  MacroMeter,
  MacroRing,
  PasswordField,
  ProgressBar,
  Screen,
  ScreenHeader,
  Sheet,
  Text,
  colors,
  macroColors,
  palette,
  radii,
  spacing,
  useToast,
} from '../../src/ui';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="eyebrow" tone="data">
        {title}
      </Text>
      {children}
    </View>
  );
}

const SWATCHES: [string, string][] = [
  ['bg', colors.bg],
  ['surface1', colors.surface1],
  ['surface2', colors.surface2],
  ['surface3', colors.surface3],
  ['accent', colors.accent],
  ['accent2', colors.accent2],
  ['lime200', palette.lime200],
  ['signal300', palette.signal300],
  ['good', colors.good],
  ['warn', colors.warn],
  ['bad', colors.bad],
  ['text', colors.text],
];

/** Catálogo visual del design system: cada componente en sus estados principales. */
export default function DevCatalog() {
  const toast = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [goals, setGoals] = useState<string[]>(['Perder grasa']);
  const [email, setEmail] = useState('');
  const toggleGoal = (goal: string) =>
    setGoals((current) =>
      current.includes(goal) ? current.filter((g) => g !== goal) : [...current, goal],
    );

  return (
    <Screen testID="dev-catalog">
      <BrandLockup size={32} />
      <ScreenHeader eyebrow="Design system" title="Componentes" icon="week" />

      <Section title="Color">
        <View style={styles.swatches}>
          {SWATCHES.map(([name, value]) => (
            <View key={name} style={styles.swatch}>
              <View style={[styles.swatchColor, { backgroundColor: value }]} />
              <Text variant="caption" tone="muted">
                {name}
              </Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Tipografía">
        <Text variant="display">Tu mejor versión</Text>
        <Text variant="number">1.450</Text>
        <Text variant="title">Martes 4 de diciembre</Text>
        <Text variant="heading">Desayuno</Text>
        <Text>Texto de cuerpo para explicaciones y descripciones de una o dos líneas.</Text>
        <Text variant="bodyStrong">Texto destacado</Text>
        <Text variant="label" tone="muted">
          Etiqueta de campo
        </Text>
        <Text variant="caption" tone="subtle">
          Nota pequeña, como la fecha del último registro.
        </Text>
      </Section>

      <Section title="Botones">
        <Button
          label="Registrar comida"
          icon="check"
          onPress={() => toast.show('Comida registrada', { tone: 'ok' })}
        />
        <View style={styles.row}>
          <Button label="Secundario" variant="secondary" onPress={() => undefined} />
          <Button label="Ver técnica" variant="ghost" icon="play" onPress={() => undefined} />
        </View>
        <View style={styles.row}>
          <Button label="Guardando" busy onPress={() => undefined} />
          <Button label="No disponible" variant="secondary" disabled />
        </View>
        <Button
          label="Eliminar registro"
          variant="danger"
          size="compact"
          onPress={() => undefined}
        />
        <Button
          label="Abrir hoja"
          variant="secondary"
          fullWidth
          onPress={() => setSheetOpen(true)}
        />
      </Section>

      <Section title="Tarjetas y progreso">
        <Card variant="raised">
          <View style={styles.hero}>
            <MacroRing progress={0.69} accessibilityLabel="Calorías: 1.450 de 2.100">
              <Text variant="number">1.450</Text>
              <Text variant="caption" tone="muted">
                de 2.100 kcal
              </Text>
            </MacroRing>
            <View style={styles.meters}>
              <MacroMeter label="Proteínas" value={112} goal={160} color={macroColors.protein} />
              <MacroMeter label="Carbohidratos" value={150} goal={210} color={macroColors.carbs} />
              <MacroMeter label="Grasas" value={70} goal={60} color={macroColors.fat} />
            </View>
          </View>
        </Card>
        <Card variant="accent">
          <Text variant="bodyStrong">Hoy toca pierna</Text>
          <Text variant="caption" tone="muted">
            5 ejercicios · 50 min
          </Text>
          <ProgressBar progress={0.4} accessibilityLabel="Entrenamiento completado" />
        </Card>
        <Card
          onPress={() => toast.show('Abriste la tarjeta')}
          accessibilityLabel="Semana 3, ver detalle"
        >
          <Text variant="bodyStrong">Semana 3</Text>
          <Text variant="caption" tone="muted">
            Tarjeta tocable
          </Text>
        </Card>
      </Section>

      <Section title="Listas">
        <View style={styles.list}>
          <ListRow
            icon="perfil"
            title="Mis datos"
            subtitle="Edad, estatura y objetivo"
            onPress={() => undefined}
          />
          <ListRow icon="foods" title="Mis comidas" value="12" onPress={() => undefined} />
          <ListRow title="Unidades" value="kg · cm" />
        </View>
      </Section>

      <Section title="Fichas">
        <View style={styles.wrap}>
          {['Perder grasa', 'Ganar músculo', 'Rendimiento'].map((goal) => (
            <Chip
              key={goal}
              label={goal}
              selected={goals.includes(goal)}
              onPress={() => toggleGoal(goal)}
            />
          ))}
        </View>
        <View style={styles.wrap}>
          <Chip label="Pesas" tone="accent" />
          <Chip label="Bajo" tone="data" />
          <Chip label="Refeed" tone="warn" />
          <Chip label="Libre" />
        </View>
      </Section>

      <Section title="Campos">
        <Field
          label="Correo"
          placeholder="tu@correo.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
          hint="Te enviaremos el enlace de acceso."
        />
        <PasswordField label="Contraseña" placeholder="Mínimo 8 caracteres" />
        <Field
          label="Peso (kg)"
          keyboardType="decimal-pad"
          defaultValue="0"
          error="Escribe un peso entre 30 y 300 kg."
        />
      </Section>

      <Section title="Avisos">
        <View style={styles.row}>
          <Button
            label="Aviso"
            size="compact"
            variant="secondary"
            onPress={() => toast.show('Cambios guardados')}
          />
          <Button
            label="Éxito"
            size="compact"
            variant="secondary"
            onPress={() => toast.show('Plan actualizado', { tone: 'ok' })}
          />
          <Button
            label="Error"
            size="compact"
            variant="secondary"
            onPress={() => toast.show('No se pudo guardar. Revisa tu conexión.', { tone: 'err' })}
          />
        </View>
      </Section>

      <Section title="Estado vacío">
        <EmptyState
          icon="foods"
          title="Aún no registras comidas hoy"
          description="Registra lo que comes para ver cuánto te falta."
          actionLabel="Registrar comida"
          onAction={() => toast.show('Registrar comida')}
        />
      </Section>

      <Section title="Íconos">
        <View style={styles.wrap}>
          {iconNames.map((name) => (
            <View key={name} style={styles.iconCell}>
              <Icon name={name} color={colors.text} />
            </View>
          ))}
        </View>
      </Section>

      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Proteínas"
        description="Qué son y para qué sirven"
        footer={<Button label="Entendido" fullWidth onPress={() => setSheetOpen(false)} />}
      >
        <Text tone="muted">
          Las proteínas son los bloques de construcción del músculo. Ayudan a reparar tejidos y
          mantener la masa muscular, especialmente en días de entrenamiento.
        </Text>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm, marginTop: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  list: { gap: spacing.xs },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  meters: { flex: 1, gap: spacing.sm, minWidth: 0 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { width: 72, gap: 4 },
  swatchColor: {
    height: 40,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border2,
  },
  iconCell: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.surface1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
