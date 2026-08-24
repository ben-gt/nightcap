import { useRef, useState } from 'react';
import { StyleSheet, View, Text, Image, Pressable, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

interface PhotoPickerProps {
  photos: string[];
  onChange: (photos: string[]) => void;
  maxPhotos?: number;
}

/**
 * Genuine local photo handling: the host picks real files from their phone,
 * each is downscaled on-device (canvas → JPEG data-URL) and persisted with
 * the draft/property. There is no upload backend yet, so nothing pretends to
 * upload — the photos live on this device and that is stated in the UI.
 */
export default function PhotoPicker({ photos, onChange, maxPhotos = 6 }: PhotoPickerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (Platform.OS !== 'web') {
    return (
      <Text style={styles.note}>
        Adding photos works from the web app for now — your place can go live without them.
      </Text>
    );
  }

  function openPicker() {
    setError(null);
    if (!inputRef.current) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.style.display = 'none';
      input.addEventListener('change', () => void handleFiles(input));
      document.body.appendChild(input);
      inputRef.current = input;
    }
    inputRef.current.value = '';
    inputRef.current.click();
  }

  async function handleFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const room = maxPhotos - photos.length;
      const added: string[] = [];
      for (const file of files.slice(0, Math.max(0, room))) {
        try {
          added.push(await downscaleToDataUrl(file));
        } catch {
          setError(`Couldn’t read ${file.name} — is it a photo?`);
        }
      }
      if (added.length > 0) onChange([...photos, ...added]);
      if (files.length > room) {
        setError(`Up to ${maxPhotos} photos for now — the first ${room} were added.`);
      }
    } finally {
      setBusy(false);
    }
  }

  function removeAt(index: number) {
    onChange(photos.filter((_, i) => i !== index));
  }

  return (
    <View>
      <View style={styles.grid}>
        {photos.map((uri, i) => (
          <View key={`${i}-${uri.slice(-16)}`} style={styles.thumbWrap}>
            <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
            {i === 0 && (
              <View style={styles.coverTag}>
                <Text style={styles.coverTagText}>Main photo</Text>
              </View>
            )}
            <Pressable
              style={styles.removeBtn}
              onPress={() => removeAt(i)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${i + 1}`}
            >
              <Ionicons name="close" size={18} color={Colors.textHi} />
            </Pressable>
          </View>
        ))}

        {photos.length < maxPhotos && (
          <Pressable
            style={({ pressed }) => [styles.addTile, pressed && styles.addTilePressed]}
            onPress={openPicker}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Add photos"
            testID="photo-add"
          >
            {busy ? (
              <ActivityIndicator color={Colors.accent} />
            ) : (
              <>
                <Ionicons name="camera" size={28} color={Colors.accent} />
                <Text style={styles.addTileText}>Add photos</Text>
              </>
            )}
          </Pressable>
        )}
      </View>

      {error && <Text style={styles.error}>{error}</Text>}
      <Text style={styles.note}>
        Photos are saved on this device with your listing. Take them in daylight — guests book
        what they can see.
      </Text>
    </View>
  );
}

/** Downscale to ≤1280px on the long edge and re-encode as JPEG (~100–250 KB). */
function downscaleToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      try {
        const MAX = 1280;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('no canvas context');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image failed to load'));
    };
    img.src = url;
  });
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  thumbWrap: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: Colors.bgElevatedHi,
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  coverTag: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.overlay,
    paddingVertical: 2,
    alignItems: 'center',
  },
  coverTagText: {
    color: Colors.white,
    fontSize: FontSize.caption,
    fontWeight: '600',
  },
  removeBtn: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 32,
    height: 32,
    borderRadius: BorderRadius.pill,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  addTilePressed: {
    backgroundColor: Colors.accentMuted,
  },
  addTileText: {
    color: Colors.accent,
    fontSize: FontSize.small,
    fontWeight: '700',
  },
  error: {
    color: Colors.danger,
    fontSize: FontSize.label,
    marginTop: Spacing.sm,
  },
  note: {
    color: Colors.textLo,
    fontSize: FontSize.small,
    lineHeight: 18,
    marginTop: Spacing.sm,
  },
});
