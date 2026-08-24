import { useState } from 'react';
import { StyleSheet, View, Text, ScrollView, Pressable, Switch, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore, selectIsHost } from '@/store';
import { DateBlock, RoomType } from '@/types';
import Button from '@/components/ui/Button';
import PhotoPicker from '@/components/host/PhotoPicker';
import { toast } from '@/components/Toast';
import { toDateStr, overlappingBookings } from '@/lib/availability';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

// ---------------------------------------------------------------------------
// One property, everything a host changes day-to-day: nightly prices (two
// taps), taking-reservations on/off, closing dates for maintenance or own
// use, and photos. Every change saves immediately and genuinely affects what
// guests can book — there is no separate "publish" step to forget.
// ---------------------------------------------------------------------------

const BLOCK_REASONS = ['Maintenance', 'Own use', 'Other'];

function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

function formatNight(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
  });
}

export default function ManagePropertyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const user = useStore((s) => s.user);
  const isHost = useStore(selectIsHost);
  const property = useStore((s) => s.properties.find((p) => p.id === id));
  const updateRoomType = useStore((s) => s.updateRoomType);
  const updateProperty = useStore((s) => s.updateProperty);

  const isOwner = !!property && !!user && (property.vendorId === user.id || user.isVendor);

  if (!property || !isHost || !isOwner) {
    return (
      <View style={styles.gate}>
        <Ionicons name="storefront-outline" size={32} color={Colors.textLo} />
        <Text style={styles.gateTitle}>Not your property</Text>
        <Text style={styles.gateCopy}>Only the owner of a listing can manage it.</Text>
        <Button title="Go back" variant="ghost" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{property.name}</Text>
      <Text style={styles.subtitle}>{property.address}</Text>

      <View style={styles.lockNote}>
        <Ionicons name="key-outline" size={18} color={Colors.textMid} />
        <Text style={styles.lockNoteText}>
          No smart lock is connected — guests see a door code clearly marked as a demo. Keep
          handing over keys as usual.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Rooms & prices</Text>
      {property.roomTypes.map((rt) => (
        <RoomCard
          key={rt.id}
          propertyId={property.id}
          roomType={rt}
          onUpdate={(updates) => updateRoomType(property.id, rt.id, updates)}
        />
      ))}

      <Text style={styles.sectionTitle}>Photos</Text>
      <PhotoPicker
        photos={property.images}
        onChange={(images) => {
          updateProperty(property.id, { images });
          toast.show('Photos saved', 'Guests see them straight away.', 'success');
        }}
      />
      <View style={{ height: Spacing.lg }} />
    </ScrollView>
  );
}

function RoomCard({
  propertyId,
  roomType,
  onUpdate,
}: {
  propertyId: string;
  roomType: RoomType;
  onUpdate: (updates: Partial<RoomType>) => void;
}) {
  const bookings = useStore((s) => s.bookings);
  const today = toDateStr(new Date());
  const [closing, setClosing] = useState(false);
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState(addDaysStr(today, 1)); // exclusive: reopens this day
  const [reason, setReason] = useState(BLOCK_REASONS[0]);

  const blocks = (roomType.blocks ?? []).filter((b) => b.end > today);

  function addBlock() {
    if (until <= from) return;
    const block: DateBlock = {
      id: `blk${Date.now().toString(36)}`,
      start: from,
      end: until,
      reason,
    };
    onUpdate({ blocks: [...(roomType.blocks ?? []), block] });
    setClosing(false);
    const guestsAffected = overlappingBookings(bookings, propertyId, roomType.id, from, until).length;
    toast.show(
      'Dates closed',
      guestsAffected > 0
        ? `Guests can no longer book those nights. Heads up: ${guestsAffected} existing ${guestsAffected === 1 ? 'stay overlaps' : 'stays overlap'} — call them if you need the room back.`
        : 'Guests can no longer book those nights.',
      'success'
    );
  }

  function removeBlock(blockId: string) {
    onUpdate({ blocks: (roomType.blocks ?? []).filter((b) => b.id !== blockId) });
    toast.show('Dates reopened', 'Guests can book those nights again.', 'success');
  }

  const nights = (b: DateBlock) => {
    const lastNight = addDaysStr(b.end, -1);
    return b.start === lastNight
      ? formatNight(b.start)
      : `${formatNight(b.start)} – ${formatNight(lastNight)}`;
  };

  return (
    <View style={styles.roomCard} testID={`room-card-${roomType.id}`}>
      <View style={styles.roomHeader}>
        <View style={styles.roomTitleWrap}>
          <Text style={styles.roomName}>{roomType.name}</Text>
          <Text style={styles.roomMeta}>
            {roomType.roomCount} {roomType.roomCount === 1 ? 'room' : 'rooms'}
            {roomType.beds && roomType.beds !== 'N/A' ? ` · ${roomType.beds}` : ''}
          </Text>
        </View>
      </View>

      {/* Price — two taps to change */}
      <View style={styles.priceRow}>
        <Text style={styles.priceLabel}>Price a night</Text>
        <View style={styles.priceControls}>
          <Pressable
            style={[styles.priceBtn, roomType.basePrice <= 5 && styles.priceBtnDisabled]}
            onPress={() => onUpdate({ basePrice: Math.max(5, roomType.basePrice - 5) })}
            disabled={roomType.basePrice <= 5}
            accessibilityRole="button"
            accessibilityLabel={`Lower ${roomType.name} price by $5`}
          >
            <Ionicons name="remove" size={22} color={Colors.textHi} />
          </Pressable>
          <Text style={styles.priceValue} testID={`price-${roomType.id}`}>
            ${roomType.basePrice}
          </Text>
          <Pressable
            style={styles.priceBtn}
            onPress={() => onUpdate({ basePrice: roomType.basePrice + 5 })}
            accessibilityRole="button"
            accessibilityLabel={`Raise ${roomType.name} price by $5`}
          >
            <Ionicons name="add" size={22} color={Colors.textHi} />
          </Pressable>
        </View>
      </View>

      {/* On/off sale */}
      <View style={styles.saleRow}>
        <View style={styles.saleTextWrap}>
          <Text style={styles.saleLabel}>Taking reservations</Text>
          <Text style={styles.saleSub}>
            {roomType.available
              ? 'Guests can book this room'
              : 'Hidden from guests until you switch it back on'}
          </Text>
        </View>
        <Switch
          value={roomType.available}
          onValueChange={(v) => onUpdate({ available: v })}
          trackColor={{ false: Colors.border, true: Colors.accent }}
          thumbColor={Colors.white}
          accessibilityLabel={`Taking reservations for ${roomType.name}`}
        />
      </View>

      {/* Closed dates */}
      {blocks.length > 0 && (
        <View style={styles.blockList}>
          {blocks.map((b) => (
            <View key={b.id} style={styles.blockRow}>
              <Ionicons name="close-circle-outline" size={18} color={Colors.warning} />
              <Text style={styles.blockText}>
                Closed {nights(b)}
                {b.reason ? ` · ${b.reason.toLowerCase()}` : ''}
              </Text>
              <Pressable
                onPress={() => removeBlock(b.id)}
                hitSlop={8}
                style={styles.blockRemove}
                accessibilityRole="button"
                accessibilityLabel={`Reopen ${nights(b)}`}
              >
                <Text style={styles.blockRemoveText}>Reopen</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {closing ? (
        <View style={styles.closeForm}>
          <Text style={styles.closeFormTitle}>Close these rooms for dates</Text>
          {Platform.OS === 'web' ? (
            <View style={styles.dateRow}>
              <View style={styles.dateField}>
                <Text style={styles.dateLabel}>First night closed</Text>
                <input
                  type="date"
                  value={from}
                  min={today}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    if (e.target.value >= until) setUntil(addDaysStr(e.target.value, 1));
                  }}
                  style={dateInputStyle}
                  data-testid="block-from"
                />
              </View>
              <View style={styles.dateField}>
                <Text style={styles.dateLabel}>Open again from</Text>
                <input
                  type="date"
                  value={until}
                  min={addDaysStr(from, 1)}
                  onChange={(e) => setUntil(e.target.value)}
                  style={dateInputStyle}
                  data-testid="block-until"
                />
              </View>
            </View>
          ) : (
            <Text style={styles.dateLabel}>Closing dates works from the web app for now.</Text>
          )}
          <View style={styles.reasonRow}>
            {BLOCK_REASONS.map((r) => {
              const active = reason === r;
              return (
                <Pressable
                  key={r}
                  style={[styles.reasonChip, active && styles.reasonChipActive]}
                  onPress={() => setReason(r)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.reasonText, active && styles.reasonTextActive]}>{r}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.closeFormActions}>
            <Button title="Cancel" variant="ghost" size="md" onPress={() => setClosing(false)} />
            <Button title="Close these dates" size="md" onPress={addBlock} />
          </View>
        </View>
      ) : (
        <Pressable
          style={({ pressed }) => [styles.closeDatesBtn, pressed && styles.closeDatesBtnPressed]}
          onPress={() => setClosing(true)}
          accessibilityRole="button"
          testID={`close-dates-${roomType.id}`}
        >
          <Ionicons name="calendar-outline" size={18} color={Colors.accent} />
          <Text style={styles.closeDatesText}>Close dates (maintenance, own use…)</Text>
        </Pressable>
      )}
    </View>
  );
}

const dateInputStyle: React.CSSProperties = {
  background: Colors.bgElevatedHi,
  border: `1px solid ${Colors.border}`,
  borderRadius: '8px',
  padding: '10px 12px',
  color: Colors.textHi,
  fontSize: '16px',
  fontFamily: 'inherit',
  width: '100%',
  colorScheme: Colors.colorScheme,
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: Spacing.md, paddingBottom: Spacing.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },

  gate: {
    flex: 1,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  gateTitle: { color: Colors.textHi, fontSize: FontSize.h1, fontWeight: '700' },
  gateCopy: { color: Colors.textMid, fontSize: FontSize.body, textAlign: 'center' },

  title: { color: Colors.textHi, fontSize: FontSize.h1, fontWeight: '700', marginTop: Spacing.sm },
  subtitle: { color: Colors.textLo, fontSize: FontSize.label, marginTop: 2, marginBottom: Spacing.md },

  lockNote: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevatedHi,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  lockNoteText: { flex: 1, color: Colors.textMid, fontSize: FontSize.label, lineHeight: 20 },

  sectionTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },

  roomCard: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  roomHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  roomTitleWrap: { flex: 1 },
  roomName: { color: Colors.textHi, fontSize: FontSize.h2, fontWeight: '700' },
  roomMeta: { color: Colors.textLo, fontSize: FontSize.label, marginTop: 1 },

  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
  },
  priceLabel: { color: Colors.textMid, fontSize: FontSize.body },
  priceControls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  priceBtn: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgElevatedHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceBtnDisabled: { opacity: 0.35 },
  priceValue: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    minWidth: 72,
    textAlign: 'center',
  },

  saleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  saleTextWrap: { flex: 1 },
  saleLabel: { color: Colors.textHi, fontSize: FontSize.body, fontWeight: '600' },
  saleSub: { color: Colors.textLo, fontSize: FontSize.label, marginTop: 1, lineHeight: 18 },

  blockList: { marginTop: Spacing.md, gap: Spacing.xs },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 44 },
  blockText: { flex: 1, color: Colors.textMid, fontSize: FontSize.label },
  blockRemove: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.sm },
  blockRemoveText: { color: Colors.accent, fontSize: FontSize.label, fontWeight: '700' },

  closeDatesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    minHeight: 48,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.accent,
    marginTop: Spacing.md,
  },
  closeDatesBtnPressed: { backgroundColor: Colors.accentMuted },
  closeDatesText: { color: Colors.accent, fontSize: FontSize.label, fontWeight: '700' },

  closeForm: {
    marginTop: Spacing.md,
    backgroundColor: Colors.bgElevatedHi,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  closeFormTitle: { color: Colors.textHi, fontSize: FontSize.body, fontWeight: '700', marginBottom: Spacing.sm },
  dateRow: { flexDirection: 'row', gap: Spacing.sm },
  dateField: { flex: 1 },
  dateLabel: { color: Colors.textMid, fontSize: FontSize.small, fontWeight: '600', marginBottom: Spacing.xs },
  reasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  reasonChip: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgElevated,
  },
  reasonChipActive: { borderColor: Colors.accent, backgroundColor: Colors.accentMuted },
  reasonText: { color: Colors.textMid, fontSize: FontSize.label, fontWeight: '600' },
  reasonTextActive: { color: Colors.accentHi },
  closeFormActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
});
