import { useState } from 'react';
import { StyleSheet, View, Text, TextInput, TextInputProps, ViewStyle } from 'react-native';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  containerStyle?: ViewStyle;
  icon?: React.ReactNode;
  /** Marks the field as required (renders an accent asterisk after the label). */
  required?: boolean;
}

export default function Input({ label, error, containerStyle, icon, required, ...props }: InputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <View style={[styles.inputWrapper, focused && styles.inputFocused, error && styles.inputError]}>
        {icon && <View style={styles.iconWrapper}>{icon}</View>}
        <TextInput
          style={[styles.input, icon ? styles.inputWithIcon : null]}
          placeholderTextColor={Colors.textLo}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
        />
      </View>
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.md,
  },
  label: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    fontWeight: '600',
    fontFamily: 'Inter-SemiBold',
    marginBottom: Spacing.xs,
  },
  required: {
    color: Colors.accent,
  },
  inputWrapper: {
    backgroundColor: Colors.bgElevatedHi,
    borderWidth: 2,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  // The single focus treatment: the wrapper (icon included) gets the accent
  // border plus a soft halo. The inner TextInput's browser outline is
  // suppressed below so there is never a second ring.
  inputFocused: {
    borderColor: Colors.accent,
    backgroundColor: Colors.bgElevated,
    boxShadow: '0 0 0 3px rgba(232, 165, 48, 0.28)',
  },
  inputError: {
    borderColor: Colors.danger,
  },
  iconWrapper: {
    paddingLeft: Spacing.md,
  },
  input: {
    flex: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    color: Colors.textHi,
    fontSize: FontSize.body,
    fontFamily: 'Inter-Regular',
    minHeight: 48,
    // Suppress the browser's own focus outline: the field carries one accent ring instead.
    outlineWidth: 0,
  },
  inputWithIcon: {
    paddingLeft: Spacing.sm,
  },
  error: {
    color: Colors.danger,
    fontSize: FontSize.caption,
    marginTop: Spacing.xs,
  },
});
