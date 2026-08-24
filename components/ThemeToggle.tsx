import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, BorderRadius } from '@/constants/theme';
import { useTheme } from '@/contexts/theme';

/**
 * Dark/light switch. One icon-button (44×44) showing the mode you'd switch
 * TO, with a matching accessible label.
 */
export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const goingTo = theme === 'dark' ? 'light' : 'dark';

  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={toggleTheme}
      accessibilityRole="button"
      accessibilityLabel={`Switch to ${goingTo} mode`}
      testID="theme-toggle"
      hitSlop={4}
    >
      <Ionicons name={theme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={20} color={Colors.textHi} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.bgElevatedHi,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
