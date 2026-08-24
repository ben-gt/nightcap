import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '@/store';
import { Property, PropertyType } from '@/types';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import PhotoPicker from '@/components/host/PhotoPicker';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';
import { ROOM_TYPE_PRESETS } from '@/data/room-presets';
import {
  ListingDraft,
  DraftRoom,
  emptyDraft,
  loadDraft,
  saveDraft,
  clearDraft,
  draftHasContent,
} from '@/lib/hostDraft';

// ---------------------------------------------------------------------------
// The listing flow. Built for a motel/farm-stay owner on a phone, on patchy
// signal, interrupted mid-way: 4 short steps, every change saved on-device as
// they go, and only the essentials gate going live (name → location → one
// room with a price). Photos, descriptions and the smart lock all come later.
// ---------------------------------------------------------------------------

const PROPERTY_TYPES: { key: PropertyType; label: string }[] = [
  { key: 'motel', label: 'Motel' },
  { key: 'cabin', label: 'Cabin / farm stay' },
  { key: 'pod', label: 'Sleep pods' },
  { key: 'rv-park', label: 'Caravan / RV park' },
  { key: 'lodge', label: 'Lodge' },
  { key: 'campground', label: 'Campground' },
];

const ARRIVAL_OPTIONS: { key: string; label: string }[] = [
  { key: '24/7', label: 'Any time' },
  { key: '14:00', label: 'From 2pm' },
  { key: '15:00', label: 'From 3pm' },
  { key: '16:00', label: 'From 4pm' },
];

const STEP_TITLES = ['Your place', 'Where is it?', 'Rooms & prices', 'Photos & go live'];

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
}

type GeoState = 'idle' | 'locating' | 'done' | 'denied' | 'failed';

const GEO_MESSAGES: Partial<Record<GeoState, string>> = {
  denied:
    'Location is blocked for this site in your browser. Typing the address below works just as well.',
  failed: 'Couldn’t get your location. Try again, or type the address below.',
};

export default function NewListingScreen() {
  const router = useRouter();
  const user = useStore((s) => s.user);
  const addProperty = useStore((s) => s.addProperty);

  const [draft, setDraftState] = useState<ListingDraft>(emptyDraft);
  const [restored, setRestored] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [liveProperty, setLiveProperty] = useState<Property | null>(null);
  const loadedRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // ── Draft restore + autosave ──
  useEffect(() => {
    if (!user || loadedRef.current) return;
    loadedRef.current = true;
    const saved = loadDraft(user.id);
    if (draftHasContent(saved)) {
      setDraftState(saved);
      setRestored(true);
    }
  }, [user]);

  const setDraft = useCallback(
    (updates: Partial<ListingDraft>) => {
      setHint(null);
      setDraftState((d) => {
        const next = { ...d, ...updates };
        if (user) {
          if (saveTimer.current) clearTimeout(saveTimer.current);
          // Step changes save NOW: an interruption right after "Continue"
          // must resume on the same step. Typing keeps a short debounce.
          if ('step' in updates || 'images' in updates || 'rooms' in updates) {
            setSaveFailed(!saveDraft(user.id, next));
          } else {
            saveTimer.current = setTimeout(() => {
              setSaveFailed(!saveDraft(user.id, next));
            }, 300);
          }
        }
        return next;
      });
    },
    [user]
  );

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  const step = draft.step;
  const goTo = (s: number) => setDraft({ step: s });

  function startOver() {
    if (user) clearDraft(user.id);
    setDraftState(emptyDraft());
    setRestored(false);
  }

  // ── Location ──
  const [geo, setGeo] = useState<GeoState>('idle');
  const [addressQuery, setAddressQuery] = useState('');
  const [addressResults, setAddressResults] = useState<NominatimResult[]>([]);
  const [addressLoading, setAddressLoading] = useState(false);
  const addressDebounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  const useMyLocation = useCallback(() => {
    if (
      Platform.OS !== 'web' ||
      typeof navigator === 'undefined' ||
      !('geolocation' in navigator)
    ) {
      setGeo('failed');
      return;
    }
    setGeo('locating');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = pos.coords.latitude;
        const longitude = pos.coords.longitude;
        let address = draft.address;
        try {
          // Best-effort readable address; the pin position is what matters.
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
            { headers: { 'User-Agent': 'RoadsideRooms/1.0' } }
          );
          const data = await res.json();
          if (data?.display_name) address = data.display_name;
        } catch {
          // Keep whatever address text they typed; coordinates are set.
        }
        setDraft({ latitude, longitude, address });
        setGeo('done');
      },
      (err) => setGeo(err.code === 1 ? 'denied' : 'failed'),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }, [draft.address, setDraft]);

  const searchAddress = useCallback(async (query: string) => {
    if (query.trim().length < 4) {
      setAddressResults([]);
      return;
    }
    setAddressLoading(true);
    try {
      const params = new URLSearchParams({
        q: query,
        format: 'json',
        countrycodes: 'au',
        limit: '5',
      });
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: { 'User-Agent': 'RoadsideRooms/1.0' },
      });
      setAddressResults(await res.json());
    } catch {
      setAddressResults([]);
    } finally {
      setAddressLoading(false);
    }
  }, []);

  function onAddressQuery(text: string) {
    setAddressQuery(text);
    if (addressDebounce.current) clearTimeout(addressDebounce.current);
    addressDebounce.current = setTimeout(() => void searchAddress(text), 400);
  }

  function pickAddress(r: NominatimResult) {
    setDraft({
      address: r.display_name,
      latitude: parseFloat(r.lat),
      longitude: parseFloat(r.lon),
    });
    setAddressQuery('');
    setAddressResults([]);
    setGeo('done');
  }

  // ── Rooms ──
  function addRoomFromPreset(presetKey: string) {
    const preset = ROOM_TYPE_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    const room: DraftRoom = {
      presetKey,
      name: preset.name === 'Custom Room Type' ? '' : preset.name,
      description: preset.description,
      beds: preset.beds,
      maxGuests: preset.maxGuests,
      features: [...preset.features],
      price: preset.suggestedPrice,
      count: 1,
    };
    setDraft({ rooms: [...draft.rooms, room] });
  }

  function updateRoom(index: number, updates: Partial<DraftRoom>) {
    setDraft({
      rooms: draft.rooms.map((r, i) => (i === index ? { ...r, ...updates } : r)),
    });
  }

  function removeRoom(index: number) {
    setDraft({ rooms: draft.rooms.filter((_, i) => i !== index) });
  }

  // ── Step gating (the minimum to be listable — nothing more) ──
  const stepProblem = useMemo((): string | null => {
    if (step === 0 && !draft.name.trim()) return 'Give your place a name to continue.';
    if (step === 1 && (draft.latitude === null || draft.longitude === null))
      return 'Set the location — use the button or type the address.';
    if (step === 2) {
      if (draft.rooms.length === 0) return 'Add at least one room type guests can book.';
      const unnamed = draft.rooms.find((r) => !r.name.trim());
      if (unnamed) return 'Give every room type a name.';
      const unpriced = draft.rooms.find((r) => r.price <= 0);
      if (unpriced) return `Set a nightly price for ${unpriced.name.trim()}.`;
    }
    return null;
  }, [step, draft]);

  function next() {
    if (stepProblem) {
      setHint(stepProblem);
      return;
    }
    setHint(null);
    goTo(step + 1);
  }

  // ── Go live ──
  function goLive() {
    if (!user) return;
    // Ids must not contain '-': listing ids are `${propertyId}-${roomTypeId}`
    // and are split on the first dash.
    const stamp = Date.now().toString(36);
    const property: Property = {
      id: `p${stamp}`,
      vendorId: user.id,
      name: draft.name.trim(),
      description: '',
      type: draft.type,
      address: draft.address.trim() || 'Address to come — location is set by pin',
      latitude: draft.latitude ?? 0,
      longitude: draft.longitude ?? 0,
      currency: 'AUD',
      images: draft.images,
      amenities: [],
      checkInTime: draft.checkInTime,
      checkOutTime: '10:00',
      roomTypes: draft.rooms.map((r, i) => ({
        id: `rt${stamp}${i}`,
        name: r.name.trim(),
        description: r.description,
        basePrice: Math.round(r.price),
        beds: r.beds,
        maxGuests: r.maxGuests,
        features: r.features,
        roomCount: r.count,
        images: [],
        available: true,
        blocks: [],
      })),
    };
    addProperty(property);
    clearDraft(user.id);
    setLiveProperty(property);
    goToDone();
  }

  const [done, setDone] = useState(false);
  function goToDone() {
    setDone(true);
  }

  if (!user) return null; // AuthGate in the layout handles sign-in.

  // ── Done screen ──
  if (done && liveProperty) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.doneWrap}>
          <View style={styles.doneIcon}>
            <Ionicons name="checkmark" size={44} color={Colors.onSuccess} />
          </View>
          <Text style={styles.doneTitle}>{liveProperty.name} is live</Text>
          <Text style={styles.doneCopy}>
            Guests can find and reserve it right now. They pay you at the property — Nightcap
            never takes the money.
          </Text>
          <View style={styles.doneNote}>
            <Ionicons name="key-outline" size={18} color={Colors.textMid} />
            <Text style={styles.doneNoteText}>
              No smart lock is connected yet, so guests see a demo door code and it says so
              plainly. Hand over keys as you do today.
            </Text>
          </View>
          <Button
            title="See tonight's guests"
            size="lg"
            onPress={() => router.replace('/(tabs)/vendor')}
            style={styles.doneBtn}
          />
          <Button
            title="View it as guests see it"
            variant="outline"
            size="lg"
            onPress={() =>
              router.replace(`/listing/${liveProperty.id}-${liveProperty.roomTypes[0]?.id}`)
            }
            style={styles.doneBtn}
          />
        </View>
      </ScrollView>
    );
  }

  const locationSet = draft.latitude !== null && draft.longitude !== null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Progress */}
      <View style={styles.progressRow}>
        {STEP_TITLES.map((_, i) => (
          <View
            key={i}
            style={[styles.progressSegment, i <= step && styles.progressSegmentDone]}
          />
        ))}
      </View>
      <Text style={styles.stepCount}>
        Step {step + 1} of {STEP_TITLES.length}
      </Text>
      <Text style={styles.stepTitle}>{STEP_TITLES[step]}</Text>

      {restored && step === 0 && (
        <View style={styles.restoredCard} testID="draft-restored">
          <Ionicons name="save-outline" size={18} color={Colors.success} />
          <Text style={styles.restoredText}>
            Picked up where you left off — nothing was lost.
          </Text>
          <Pressable onPress={startOver} hitSlop={8} accessibilityRole="button">
            <Text style={styles.restoredReset}>Start over</Text>
          </Pressable>
        </View>
      )}
      {saveFailed && (
        <Text style={styles.saveWarning}>
          Heads up: this device couldn’t save your progress (storage is full). Finishing in one
          go will still work.
        </Text>
      )}

      {/* ── STEP 1: name + kind ── */}
      {step === 0 && (
        <>
          <Input
            label="What's your place called?"
            value={draft.name}
            onChangeText={(v) => setDraft({ name: v })}
            placeholder="e.g. Riverbend Motel"
            autoCapitalize="words"
            testID="wizard-name"
          />
          <Text style={styles.fieldLabel}>What kind of place is it?</Text>
          <View style={styles.chipWrap}>
            {PROPERTY_TYPES.map((t) => {
              const active = draft.type === t.key;
              return (
                <Pressable
                  key={t.key}
                  style={[styles.bigChip, active && styles.bigChipActive]}
                  onPress={() => setDraft({ type: t.key })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.bigChipText, active && styles.bigChipTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.fieldLabel}>When can guests arrive?</Text>
          <View style={styles.chipWrap}>
            {ARRIVAL_OPTIONS.map((o) => {
              const active = draft.checkInTime === o.key;
              return (
                <Pressable
                  key={o.key}
                  style={[styles.bigChip, active && styles.bigChipActive]}
                  onPress={() => setDraft({ checkInTime: o.key })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.bigChipText, active && styles.bigChipTextActive]}>
                    {o.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {/* ── STEP 2: location ── */}
      {step === 1 && (
        <>
          {locationSet ? (
            <View style={styles.locationSetCard} testID="location-set">
              <Ionicons name="location" size={22} color={Colors.success} />
              <View style={styles.locationSetInfo}>
                <Text style={styles.locationSetTitle}>Location set</Text>
                <Text style={styles.locationSetDetail} numberOfLines={3}>
                  {draft.address.trim() ||
                    `${draft.latitude?.toFixed(4)}, ${draft.longitude?.toFixed(4)}`}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setDraft({ latitude: null, longitude: null });
                  setGeo('idle');
                }}
                hitSlop={8}
                accessibilityRole="button"
                style={styles.locationChange}
              >
                <Text style={styles.locationChangeText}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={styles.helper}>
                If you’re at the property now, one tap does it:
              </Text>
              <Pressable
                style={({ pressed }) => [styles.geoButton, pressed && styles.geoButtonPressed]}
                onPress={useMyLocation}
                disabled={geo === 'locating'}
                accessibilityRole="button"
                testID="use-my-location"
              >
                {geo === 'locating' ? (
                  <ActivityIndicator color={Colors.onAccent} />
                ) : (
                  <Ionicons name="locate" size={22} color={Colors.onAccent} />
                )}
                <Text style={styles.geoButtonText}>
                  {geo === 'locating' ? 'Finding you…' : 'Use my location'}
                </Text>
              </Pressable>
              {GEO_MESSAGES[geo] && <Text style={styles.geoError}>{GEO_MESSAGES[geo]}</Text>}

              <Text style={styles.orDivider}>— or type the address —</Text>
              <Input
                label=""
                value={addressQuery}
                onChangeText={onAddressQuery}
                placeholder="e.g. 4 Main St, Dubbo"
                testID="address-search"
              />
              {addressLoading && <ActivityIndicator color={Colors.accent} />}
              {addressResults.map((r, i) => (
                <Pressable
                  key={`${r.lat}-${r.lon}-${i}`}
                  style={({ pressed }) => [
                    styles.addressOption,
                    pressed && styles.addressOptionPressed,
                  ]}
                  onPress={() => pickAddress(r)}
                >
                  <Ionicons name="location-outline" size={18} color={Colors.textMid} />
                  <Text style={styles.addressOptionText} numberOfLines={2}>
                    {r.display_name}
                  </Text>
                </Pressable>
              ))}
            </>
          )}
        </>
      )}

      {/* ── STEP 3: rooms & prices ── */}
      {step === 2 && (
        <>
          {draft.rooms.map((room, i) => (
            <View key={`${room.presetKey}-${i}`} style={styles.roomCard}>
              <View style={styles.roomCardTop}>
                <Input
                  label=""
                  value={room.name}
                  onChangeText={(v) => updateRoom(i, { name: v })}
                  placeholder="Room name, e.g. Queen Room"
                  containerStyle={styles.roomNameInput}
                />
                <Pressable
                  onPress={() => removeRoom(i)}
                  hitSlop={8}
                  style={styles.roomRemove}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${room.name || 'room type'}`}
                >
                  <Ionicons name="trash-outline" size={20} color={Colors.danger} />
                </Pressable>
              </View>
              {!!room.beds && (
                <Text style={styles.roomMeta}>
                  {room.beds} · sleeps {room.maxGuests}
                </Text>
              )}
              <Stepper
                label="Price a night"
                value={room.price}
                display={`$${room.price}`}
                step={5}
                min={5}
                onChange={(v) => updateRoom(i, { price: v })}
              />
              <Stepper
                label="How many of these rooms?"
                value={room.count}
                display={String(room.count)}
                step={1}
                min={1}
                onChange={(v) => updateRoom(i, { count: v })}
              />
            </View>
          ))}

          <Text style={styles.fieldLabel}>
            {draft.rooms.length === 0 ? 'What can guests book?' : 'Add another room type'}
          </Text>
          <View style={styles.chipWrap}>
            {ROOM_TYPE_PRESETS.map((p) => (
              <Pressable
                key={p.key}
                style={styles.presetChip}
                onPress={() => addRoomFromPreset(p.key)}
                accessibilityRole="button"
              >
                <Text style={styles.presetChipName}>
                  {p.key === 'custom' ? 'Something else' : p.name}
                </Text>
                {p.suggestedPrice > 0 && (
                  <Text style={styles.presetChipPrice}>~${p.suggestedPrice}</Text>
                )}
              </Pressable>
            ))}
          </View>
          <Text style={styles.helper}>
            Prices can be changed any time — takes two taps from your Host screen.
          </Text>
        </>
      )}

      {/* ── STEP 4: photos + go live ── */}
      {step === 3 && (
        <>
          <PhotoPicker photos={draft.images} onChange={(images) => setDraft({ images })} />
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>{draft.name.trim()}</Text>
            <Text style={styles.summaryLine}>
              {draft.address.trim() ||
                `Pinned at ${draft.latitude?.toFixed(3)}, ${draft.longitude?.toFixed(3)}`}
            </Text>
            {draft.rooms.map((r, i) => (
              <Text key={i} style={styles.summaryLine}>
                {r.count} × {r.name.trim()} — ${r.price} a night
              </Text>
            ))}
          </View>
          <View style={styles.lockNote}>
            <Ionicons name="key-outline" size={18} color={Colors.textMid} />
            <Text style={styles.lockNoteText}>
              No smart lock? No problem — you can go live now. Guests will see a door code
              clearly marked as a demo until a lock is connected, so keep handing over keys as
              usual.
            </Text>
          </View>
          <Button title="Put my place live" size="lg" onPress={goLive} />
          <Text style={styles.helper}>
            You can add photos, close dates and change prices any time after going live.
          </Text>
        </>
      )}

      {/* ── Nav ── */}
      {hint && <Text style={styles.hintText}>{hint}</Text>}
      <View style={styles.navRow}>
        {step > 0 ? (
          <Button title="Back" variant="ghost" size="lg" onPress={() => goTo(step - 1)} />
        ) : (
          <View />
        )}
        {step < 3 && (
          <Button
            title="Continue"
            size="lg"
            onPress={next}
            disabled={!!stepProblem}
            style={styles.continueBtn}
          />
        )}
      </View>
      {step < 3 && !!stepProblem && !hint && (
        <Text style={styles.gateExplainer}>{stepProblem}</Text>
      )}
    </ScrollView>
  );
}

/** Big-target +/- control: no keyboard needed for prices and counts. */
function Stepper({
  label,
  value,
  display,
  step,
  min,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  step: number;
  min: number;
  onChange: (v: number) => void;
}) {
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperControls}>
        <Pressable
          style={[styles.stepperBtn, value <= min && styles.stepperBtnDisabled]}
          onPress={() => onChange(Math.max(min, value - step))}
          disabled={value <= min}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
        >
          <Ionicons name="remove" size={22} color={Colors.textHi} />
        </Pressable>
        <Text style={styles.stepperValue}>{display}</Text>
        <Pressable
          style={styles.stepperBtn}
          onPress={() => onChange(value + step)}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
        >
          <Ionicons name="add" size={22} color={Colors.textHi} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },

  progressRow: { flexDirection: 'row', gap: Spacing.xs, marginBottom: Spacing.sm },
  progressSegment: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.bgElevatedHi,
  },
  progressSegmentDone: { backgroundColor: Colors.accent },
  stepCount: { color: Colors.textLo, fontSize: FontSize.small, fontWeight: '600' },
  stepTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },

  restoredCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.successBg,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  restoredText: { flex: 1, color: Colors.textMid, fontSize: FontSize.label, lineHeight: 20 },
  restoredReset: { color: Colors.accent, fontSize: FontSize.label, fontWeight: '700', padding: Spacing.xs },
  saveWarning: {
    color: Colors.warning,
    fontSize: FontSize.label,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },

  fieldLabel: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    fontWeight: '600',
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  },
  helper: { color: Colors.textLo, fontSize: FontSize.label, lineHeight: 20, marginBottom: Spacing.md },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.md },
  bigChip: {
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgElevated,
  },
  bigChipActive: { borderColor: Colors.accent, backgroundColor: Colors.accentMuted },
  bigChipText: { color: Colors.textMid, fontSize: FontSize.body, fontWeight: '600' },
  bigChipTextActive: { color: Colors.accentHi },

  // Location
  geoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    minHeight: 60,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accent,
    marginBottom: Spacing.sm,
  },
  geoButtonPressed: { opacity: 0.85 },
  geoButtonText: { color: Colors.onAccent, fontSize: FontSize.h2, fontWeight: '700' },
  geoError: { color: Colors.danger, fontSize: FontSize.label, lineHeight: 20, marginBottom: Spacing.sm },
  orDivider: {
    color: Colors.textLo,
    fontSize: FontSize.label,
    textAlign: 'center',
    marginVertical: Spacing.md,
  },
  addressOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bgElevated,
    marginBottom: Spacing.sm,
  },
  addressOptionPressed: { backgroundColor: Colors.bgElevatedHi },
  addressOptionText: { flex: 1, color: Colors.textHi, fontSize: FontSize.label, lineHeight: 20 },
  locationSetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.success,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  locationSetInfo: { flex: 1 },
  locationSetTitle: { color: Colors.success, fontSize: FontSize.body, fontWeight: '700' },
  locationSetDetail: { color: Colors.textMid, fontSize: FontSize.label, lineHeight: 20, marginTop: 2 },
  locationChange: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.sm },
  locationChangeText: { color: Colors.accent, fontSize: FontSize.label, fontWeight: '700' },

  // Rooms
  roomCard: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  roomCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  roomNameInput: { flex: 1, marginBottom: 0 },
  roomRemove: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomMeta: { color: Colors.textLo, fontSize: FontSize.label, marginTop: Spacing.xs },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  stepperLabel: { color: Colors.textMid, fontSize: FontSize.body, flexShrink: 1 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  stepperBtn: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgElevatedHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: { opacity: 0.35 },
  stepperValue: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
    minWidth: 64,
    textAlign: 'center',
  },
  presetChip: {
    minHeight: 56,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.accent,
    backgroundColor: Colors.bgElevated,
  },
  presetChipName: { color: Colors.accent, fontSize: FontSize.body, fontWeight: '700' },
  presetChipPrice: { color: Colors.textLo, fontSize: FontSize.small, marginTop: 1 },

  // Summary / go live
  summaryCard: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  summaryTitle: { color: Colors.textHi, fontSize: FontSize.h2, fontWeight: '700' },
  summaryLine: { color: Colors.textMid, fontSize: FontSize.label, lineHeight: 20 },
  lockNote: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevatedHi,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  lockNoteText: { flex: 1, color: Colors.textMid, fontSize: FontSize.label, lineHeight: 20 },

  // Nav
  hintText: { color: Colors.danger, fontSize: FontSize.label, marginTop: Spacing.md },
  navRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.lg,
    gap: Spacing.md,
  },
  continueBtn: { flex: 1 },
  gateExplainer: { color: Colors.textLo, fontSize: FontSize.label, marginTop: Spacing.sm, textAlign: 'right' },

  // Done
  doneWrap: { alignItems: 'center', paddingTop: Spacing.xl },
  doneIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  doneTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    textAlign: 'center',
  },
  doneCopy: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  doneNote: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevatedHi,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  doneNoteText: { flex: 1, color: Colors.textMid, fontSize: FontSize.label, lineHeight: 20 },
  doneBtn: { alignSelf: 'stretch', marginTop: Spacing.sm },
});
