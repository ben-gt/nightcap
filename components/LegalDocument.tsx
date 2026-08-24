import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

export interface LegalSection {
  heading: string;
  /** Short, honest description of what this section will cover. Not legal text. */
  body: string;
}

interface LegalDocumentProps {
  title: string;
  sections: LegalSection[];
}

/**
 * Skeleton for a legal document whose final wording the operator has not yet
 * supplied. The draft notice is deliberately loud: nothing on this screen is
 * binding text, and it must not read as if it were.
 */
export default function LegalDocument({ title, sections }: LegalDocumentProps) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{title}</Text>

      <View style={styles.draftNotice} accessibilityRole="alert">
        <Ionicons name="alert-circle" size={20} color={Colors.warning} style={styles.draftIcon} />
        <View style={{ flex: 1 }}>
          <Text style={styles.draftTitle}>Draft — not yet finalised</Text>
          <Text style={styles.draftBody}>
            This document has not been finalised and is not binding. Contact the operator for the
            current terms. The headings below show what the final document will cover.
          </Text>
        </View>
      </View>

      {sections.map((section) => (
        <View key={section.heading} style={styles.section}>
          <Text style={styles.heading}>{section.heading}</Text>
          <Text style={styles.body}>{section.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  title: {
    color: Colors.textHi,
    fontSize: FontSize.xxl,
    fontWeight: '700',
    marginBottom: Spacing.md,
  },
  draftNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.accentMuted,
    borderLeftWidth: 3,
    borderLeftColor: Colors.warning,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  draftIcon: {
    marginRight: Spacing.sm,
    marginTop: 1,
  },
  draftTitle: {
    color: Colors.warning,
    fontSize: FontSize.md,
    fontWeight: '700',
    marginBottom: Spacing.xs,
  },
  draftBody: {
    color: Colors.textMid,
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  heading: {
    color: Colors.textHi,
    fontSize: FontSize.lg,
    fontWeight: '700',
    marginBottom: Spacing.xs,
  },
  body: {
    color: Colors.textMid,
    fontSize: FontSize.md,
    lineHeight: 24,
  },
});
