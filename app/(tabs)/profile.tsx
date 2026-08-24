import { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';
import { useStore, selectMyBookings, selectIsHost } from '@/store';
import { useAuth } from '@/contexts/auth';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import ConfirmDialog from '@/components/ConfirmDialog';
import { toast } from '@/components/Toast';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

function NavRow({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.navRow,
        pressed && { backgroundColor: Colors.bgElevatedHi },
      ]}
      onPress={onPress}
    >
      <View style={styles.navRowLeft}>
        <Ionicons
          name={icon as any}
          size={20}
          color={danger ? Colors.danger : Colors.textMid}
        />
        <Text style={[styles.navRowLabel, danger && { color: Colors.danger }]}>
          {label}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textLo} />
    </Pressable>
  );
}

/** Avatar initials: from the name when there is one, else the first letter of the sign-in identity. */
function initialsFor(name: string, email: string, phone: string): string {
  const trimmed = name.trim();
  if (trimmed) {
    return trimmed
      .split(/\s+/)
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
  if (email.trim()) return email.trim()[0].toUpperCase();
  if (phone.trim()) return '☎';
  return '?';
}

export default function ProfileScreen() {
  const router = useRouter();
  const user = useStore((s) => s.user);
  const updateUser = useStore((s) => s.updateUser);
  // Same user-scoped source My Stays uses — never a global or hardcoded count.
  const myBookings = useStore(useShallow(selectMyBookings));
  const isHost = useStore(selectIsHost);
  const { login, logout, isLoading, authError } = useAuth();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  // ── Signed-out state ──────────────────────────────────────────────
  if (!user) {
    return (
      <View style={[styles.container, styles.centered]}>
        {/* Brand mark: the same shield-and-pin used in the Explore header */}
        <Image
          source={require('@/assets/images/icon.png')}
          style={styles.logoMark}
          accessibilityLabel="Roadside Rooms"
          testID="signed-out-logo"
        />

        <Text style={styles.signedOutTitle}>Roadside Rooms</Text>
        <Text style={styles.signedOutCopy}>
          Sign in to see your stays, get directions{'\n'}and find your door codes.
        </Text>

        <Button
          title="Sign in"
          onPress={login}
          loading={isLoading}
          size="lg"
          style={{ marginTop: Spacing.xl, alignSelf: 'stretch' }}
        />

        {authError && (
          <Text style={styles.authError}>{authError}</Text>
        )}

        <Pressable
          onPress={login}
          disabled={isLoading}
          style={styles.createAccountPressable}
          accessibilityRole="button"
        >
          <Text style={styles.createAccountLink}>Create account</Text>
        </Pressable>
      </View>
    );
  }

  // ── Signed-in helpers ─────────────────────────────────────────────
  const myBookingsCount = myBookings.filter((b) => b.status !== 'cancelled').length;
  // Derived from the session, not a claim about verification.
  const signInMethod = user.phone ? 'Phone' : 'Passkey';
  const hasName = user.name.trim().length > 0;
  const memberSince = new Date(user.createdAt).toLocaleDateString('en-AU', {
    month: 'long',
    year: 'numeric',
  });

  function handleSave() {
    updateUser({ name: name.trim(), email: email.trim(), phone: phone.trim() });
    setEditing(false);
  }

  function handleCancel() {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setPhone(user?.phone ?? '');
    setEditing(false);
  }

  async function handleSignOut() {
    setConfirmSignOut(false);
    await logout();
    toast.show('Signed out', 'See you on the road. Sign back in any time to see your stays.', 'info');
  }

  // ── Signed-in state ───────────────────────────────────────────────
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Avatar + name header. The email/phone is shown once, in the details card below. */}
      <View style={styles.avatarSection}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarInitials}>{initialsFor(user.name, user.email, user.phone)}</Text>
        </View>
        {!editing && (
          <>
            {hasName ? (
              <Text style={styles.userName} numberOfLines={2} testID="profile-heading">
                {user.name}
              </Text>
            ) : (
              <>
                <Text style={styles.userName} numberOfLines={1} testID="profile-heading">
                  Welcome
                </Text>
                <Pressable
                  onPress={() => setEditing(true)}
                  style={styles.addNamePressable}
                  accessibilityRole="button"
                  testID="add-name"
                >
                  <Ionicons name="pencil" size={14} color={Colors.accent} />
                  <Text style={styles.addNameLink}>Add your name</Text>
                </Pressable>
              </>
            )}
            <Text style={styles.memberSince}>
              {signInMethod} account · Member since {memberSince}
            </Text>
          </>
        )}
      </View>

      {/* Account details */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Account details</Text>
          {!editing && (
            <Pressable
              onPress={() => setEditing(true)}
              style={styles.editPressable}
              accessibilityRole="button"
              accessibilityLabel="Edit account details"
              testID="edit-details"
            >
              <Text style={styles.editLink}>Edit</Text>
            </Pressable>
          )}
        </View>

        {editing ? (
          <View style={styles.card}>
            <Input label="Full name" value={name} onChangeText={setName} autoCapitalize="words" />
            <Input
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Input label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <View style={styles.editActions}>
              <Button title="Cancel" variant="ghost" size="sm" onPress={handleCancel} />
              <Button title="Save" size="sm" onPress={handleSave} />
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            {/* Empty values are never rendered as blank rows. */}
            <DetailRow icon="person-outline" label="Name" value={user.name} placeholder="Not added yet" />
            {!!user.email && <DetailRow icon="mail-outline" label="Email" value={user.email} />}
            {!!user.phone && <DetailRow icon="call-outline" label="Phone" value={user.phone} />}
          </View>
        )}
      </View>

      {/* Activity stats */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Activity</Text>
        <View style={styles.statsRow}>
          <View style={styles.statCard} testID="stat-tile">
            <Text style={styles.statValue} numberOfLines={1}>{myBookingsCount}</Text>
            <Text style={styles.statLabel} numberOfLines={1}>{myBookingsCount === 1 ? 'Stay' : 'Stays'}</Text>
          </View>
          <View style={styles.statCard} testID="stat-tile">
            <Text style={styles.statValue} numberOfLines={1}>{signInMethod}</Text>
            <Text style={styles.statLabel} numberOfLines={1}>Sign-in</Text>
          </View>
        </View>
      </View>

      {/* Hosting: hosts get a shortcut to their Host screen; everyone else
          gets the door into listing their own place (the growth funnel). */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Hosting</Text>
        <View style={styles.navCard}>
          {isHost ? (
            <NavRow
              icon="storefront-outline"
              label="Your Host screen"
              onPress={() => router.push('/(tabs)/vendor')}
            />
          ) : (
            <NavRow
              icon="home-outline"
              label="List your place on Roadside Rooms"
              onPress={() => router.push('/admin/new')}
            />
          )}
        </View>
      </View>

      {/* Navigation rows */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Settings</Text>
        {/* Only rows that lead somewhere: "coming soon" dead ends were removed. */}
        <View style={styles.navCard}>
          <NavRow
            icon="receipt-outline"
            label="Your stays"
            onPress={() => router.push('/(tabs)/bookings')}
          />
          <View style={styles.navDivider} />
          <NavRow
            icon="document-text-outline"
            label="Terms"
            onPress={() => router.push('/terms')}
          />
          <View style={styles.navDivider} />
          <NavRow
            icon="shield-outline"
            label="Privacy Policy"
            onPress={() => router.push('/privacy')}
          />
          <View style={styles.navDivider} />
          <NavRow
            icon="log-out-outline"
            label="Sign out"
            danger
            onPress={() => setConfirmSignOut(true)}
          />
        </View>
      </View>

      <ConfirmDialog
        visible={confirmSignOut}
        title="Sign out of Roadside Rooms?"
        message="Your stays and door codes stay on this device, but you'll need to sign in again to see them."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        destructive
        onConfirm={handleSignOut}
        onCancel={() => setConfirmSignOut(false)}
      />

      {/* Bottom spacer */}
      <View style={{ height: Spacing.xxl }} />
    </ScrollView>
  );
}

function DetailRow({
  icon,
  label,
  value,
  placeholder,
}: {
  icon: string;
  label: string;
  value: string;
  placeholder?: string;
}) {
  const empty = !value.trim();
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon as any} size={18} color={Colors.textLo} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, empty && styles.detailValueEmpty]}>
        {empty ? placeholder ?? '—' : value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },

  // ── Logo mark (signed-out) ──────────────────────────────────────
  logoMark: {
    width: 120,
    height: 108,
    resizeMode: 'contain',
    marginBottom: Spacing.md,
  },
  signedOutTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
  },
  signedOutCopy: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    textAlign: 'center',
    lineHeight: 24,
    marginTop: Spacing.sm,
  },
  createAccountPressable: {
    marginTop: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
  },
  createAccountLink: {
    color: Colors.accent,
    fontSize: FontSize.label,
    fontWeight: '600',
  },
  authError: {
    color: Colors.danger,
    fontSize: FontSize.label,
    textAlign: 'center',
    marginTop: Spacing.md,
  },

  // ── Avatar header ───────────────────────────────────────────────
  avatarSection: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  avatarInitials: {
    color: Colors.onAccent,
    fontSize: FontSize.xl,
    fontWeight: '700',
  },
  userName: {
    color: Colors.textHi,
    fontSize: FontSize.xl,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  addNamePressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
  },
  addNameLink: {
    color: Colors.accent,
    fontSize: FontSize.label,
    fontWeight: '600',
  },
  memberSince: {
    color: Colors.textLo,
    fontSize: FontSize.small,
    marginTop: Spacing.xs,
  },

  // ── Sections ────────────────────────────────────────────────────
  section: {
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
    marginBottom: Spacing.sm,
  },
  editPressable: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  editLink: {
    color: Colors.accent,
    fontSize: FontSize.label,
    fontWeight: '600',
  },

  // ── Card ────────────────────────────────────────────────────────
  card: {
    backgroundColor: Colors.bgElevated,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
  },

  // ── Detail rows ─────────────────────────────────────────────────
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  detailLabel: {
    color: Colors.textLo,
    fontSize: FontSize.label,
    width: 52,
  },
  detailValue: {
    color: Colors.textHi,
    fontSize: FontSize.label,
    flex: 1,
  },
  detailValueEmpty: {
    color: Colors.textLo,
    fontStyle: 'italic',
  },

  // ── Edit form ───────────────────────────────────────────────────
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },

  // ── Status ──────────────────────────────────────────────────────
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  statusLabel: {
    color: Colors.textHi,
    fontSize: FontSize.body,
  },
  hint: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    marginTop: Spacing.sm,
  },

  // ── Badge ───────────────────────────────────────────────────────

  // ── Stats ───────────────────────────────────────────────────────
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.bgElevated,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    alignItems: 'center',
  },
  statValue: {
    color: Colors.accent,
    fontSize: FontSize.xl,
    fontWeight: '700',
  },
  statLabel: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    marginTop: Spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statValueFit: {
    fontSize: FontSize.h2,
  },

  // ── Nav rows ────────────────────────────────────────────────────
  navCard: {
    backgroundColor: Colors.bgElevated,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  navRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  navRowLabel: {
    color: Colors.textHi,
    fontSize: FontSize.body,
  },
  navDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.md,
  },

  // ── Danger ──────────────────────────────────────────────────────
  dangerLink: {
    color: Colors.danger,
    fontSize: FontSize.label,
  },
});
