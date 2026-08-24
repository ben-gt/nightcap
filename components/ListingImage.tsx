import { Image, View, Text, StyleSheet, StyleProp, ImageStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize } from '@/constants/theme';

interface ListingImageProps {
  /** First photo of the listing, if any. */
  uri?: string;
  style: StyleProp<ImageStyle>;
  /** Show the "No photos yet" caption (for tiles big enough to fit it). */
  showLabel?: boolean;
  iconSize?: number;
}

/**
 * A listing photo, or an honest placeholder when the host hasn't added any.
 * Never a stock image: what guests see as "this property" must be something
 * the host actually provided.
 */
export default function ListingImage({ uri, style, showLabel, iconSize = 22 }: ListingImageProps) {
  if (uri) {
    return <Image source={{ uri }} style={style} resizeMode="cover" />;
  }
  return (
    <View style={[style as StyleProp<any>, styles.placeholder]}>
      <Ionicons name="image-outline" size={iconSize} color={Colors.textLo} />
      {showLabel && <Text style={styles.placeholderText}>No photos yet</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: Colors.bgElevatedHi,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  placeholderText: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    fontWeight: '600',
  },
});
