import { Feather } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as MediaLibrary from "expo-media-library/legacy";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView as DeviceSafeAreaView } from "react-native-safe-area-context";

type LibraryVideo = {
  id: string;
  uri: string;
  name: string;
  size?: number;
};

const colors = {
  background: "#090D14",
  surface: "#111827",
  surfaceRaised: "#1E293B",
  border: "#273449",
  text: "#F8FAFC",
  muted: "#94A3B8",
  accent: "#38BDF8",
  accentText: "#071522",
};

function formatFileSize(size?: number) {
  if (!size) return "Video";
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function VideoPlayerModal({
  video,
  onClose,
}: {
  video: LibraryVideo;
  onClose: () => void;
}) {
  const player = useVideoPlayer(video.uri, (videoPlayer) => {
    videoPlayer.play();
  });

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      visible
    >
      <DeviceSafeAreaView style={styles.playerScreen}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={colors.background}
        />
        <View style={styles.playerHeader}>
          <Pressable
            accessibilityLabel="Close video player"
            accessibilityRole="button"
            hitSlop={12}
            onPress={onClose}
            style={styles.closeButton}
          >
            <Feather color={colors.text} name="arrow-left" size={22} />
          </Pressable>
          <Text numberOfLines={1} style={styles.playerTitle}>
            {video.name}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
        <VideoView
          contentFit="contain"
          nativeControls
          player={player}
          style={styles.videoView}
        />
        <View style={styles.playerFooter}>
          <Text numberOfLines={2} style={styles.playerFooterTitle}>
            {video.name}
          </Text>
          <Text style={styles.playerFooterMeta}>
            {formatFileSize(video.size)}
          </Text>
        </View>
      </DeviceSafeAreaView>
    </Modal>
  );
}

export default function Vidora() {
  const [videos, setVideos] = useState<LibraryVideo[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [playingVideo, setPlayingVideo] = useState<LibraryVideo | null>(null);
  const [hasMediaPermission, setHasMediaPermission] = useState(false);

  // Search Function
  const filteredVideos = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return videos;
    return videos.filter((video) =>
      video.name.toLocaleLowerCase().includes(query),
    );
  }, [search, videos]);

  const requestMediaPermission = async () => {
    try {
      setIsImporting(true);

      const permission = await MediaLibrary.requestPermissionsAsync(false, [
        "video",
      ]);

      if (permission.granted) {
        await loadDeviceVideos();
      } else {
        Alert.alert(
          "Permission Required",
          "Please allow access to your videos to use the video library.",
        );
      }
    } catch (error) {
      console.error("Permission error:", error);
    } finally {
      setIsImporting(false);
    }
  };

  const handleAllowMedia = async () => {
    try {
      setLoading(true);

      const deviceVideos = await getDeviceVideos();

      setVideos(deviceVideos);

      console.log("Videos retrieved:", deviceVideos.length);
    } catch (error) {
      console.error("Failed to retrieve videos:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadDeviceVideos = useCallback(async () => {
    try {
      setLoading(true);

      let allVideos: any[] = [];
      let hasNextPage = true;
      let after: string | undefined;

      while (hasNextPage) {
        const result = await MediaLibrary.getAssetsAsync({
          mediaType: "video",
          first: 100,
          after,
          sortBy: ["creationTime"],
        });

        allVideos = [...allVideos, ...result.assets];

        hasNextPage = result.hasNextPage;
        after = result.endCursor;
      }

      const formattedVideos = allVideos.map((video) => ({
        id: video.id,
        name: video.filename,
        uri: video.uri,
        duration: video.duration,
        width: video.width,
        height: video.height,
        size: 0,
      }));

      setVideos(formattedVideos);

      console.log(`Found ${formattedVideos.length} videos`);
    } catch (error) {
      console.error("Failed to scan videos:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  // Function to automatically scan the device for a new video
  useEffect(() => {
    // Check existing permission when the screen opens
    const checkPermission = async () => {
      try {
        const permission = await MediaLibrary.getPermissionsAsync(false, [
          "video",
        ]);

        if (permission.granted) {
          await loadDeviceVideos();
        }
      } catch (error) {
        console.error("Permission check failed:", error);
      }
    };

    checkPermission();

    // Listen for changes in the device media library
    const mediaSubscription = MediaLibrary.addListener(() => {
      loadDeviceVideos();
    });

    // Scan again when the user returns to the app
    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextAppState) => {
        if (nextAppState === "active") {
          checkPermission();
        }
      },
    );

    return () => {
      mediaSubscription.remove();
      appStateSubscription.remove();
    };
  }, [loadDeviceVideos]);

  async function importVideos() {
    setIsImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "video/*",
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (result.canceled) return;

      const importedVideos = result.assets.map((asset) => ({
        id: asset.uri,
        uri: asset.uri,
        name: asset.name,
        size: asset.size,
      }));

      setVideos((currentVideos) => {
        const existingIds = new Set(currentVideos.map((video) => video.id));
        return [
          ...currentVideos,
          ...importedVideos.filter((video) => !existingIds.has(video.id)),
        ];
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Please try importing your video again.";
      Alert.alert("Couldn't import videos", message);
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <DeviceSafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.brandMark}>
            <Feather color={colors.accentText} name="play" size={17} />
          </View>
          <Text style={styles.brandName}>Library</Text>
        </View>
        <View>
          <Feather color={colors.muted} name="search" size={23} />
        </View>
      </View>

      <FlatList
        contentContainerStyle={styles.content}
        data={filteredVideos}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <View style={styles.emptyArtwork}>
              <View style={styles.artworkTile}>
                <Feather color={colors.accent} name="film" size={31} />
              </View>
              <View style={styles.artworkPlay}>
                <Feather color={colors.accentText} name="play" size={16} />
              </View>
            </View>
            <Text style={styles.emptyTitle}>No Videos Found</Text>
            <Text style={styles.emptyBody}>Add videos from your device</Text>
            <Pressable
              accessibilityRole="button"
              disabled={isImporting}
              onPress={requestMediaPermission}
              style={({ pressed }) => [
                styles.emptyButton,
                pressed && styles.buttonPressed,
                isImporting && styles.buttonDisabled,
              ]}
            >
              {isImporting ? (
                <ActivityIndicator color={colors.accentText} />
              ) : (
                <View style={styles.emptybuttonbg}>
                  <Text style={styles.emptyButtonText}>
                    {loading ? "Loading Videos..." : "Allow Media Access"}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        }
        ListHeaderComponent={
          <View>
            <View style={styles.searchBox}>
              <Feather color={colors.muted} name="search" size={17} />
              <TextInput
                accessibilityLabel="Search videos"
                onChangeText={setSearch}
                placeholder="Search your videos"
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                selectionColor={colors.accent}
                style={styles.searchInput}
                value={search}
              />
              {search.length > 0 && (
                <Pressable
                  accessibilityLabel="Clear search"
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => setSearch("")}
                >
                  <Feather color={colors.muted} name="x-circle" size={17} />
                </Pressable>
              )}
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityLabel={`Play ${item.name}`}
            accessibilityRole="button"
            onPress={() => setPlayingVideo(item)}
            style={({ pressed }) => [
              styles.videoRow,
              pressed && styles.videoRowPressed,
            ]}
          >
            <View
              style={[
                styles.thumbnail,
                index % 3 === 1 && styles.thumbnailAlt,
                index % 3 === 2 && styles.thumbnailWarm,
              ]}
            >
              <Feather color={colors.accent} name="film" size={23} />
              <View style={styles.thumbnailPlay}>
                <Feather color={colors.text} name="play" size={11} />
              </View>
            </View>
            <View style={styles.videoDetails}>
              <Text numberOfLines={1} style={styles.videoName}>
                {item.name}
              </Text>
              <Text style={styles.videoMeta}>{formatFileSize(item.size)}</Text>
            </View>
            <Feather color={colors.muted} name="more-vertical" size={19} />
          </Pressable>
        )}
        showsVerticalScrollIndicator={false}
      />
      {playingVideo && (
        <VideoPlayerModal
          onClose={() => setPlayingVideo(null)}
          video={playingVideo}
        />
      )}
    </DeviceSafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    height: 64,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brandMark: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 36,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 7,
  },
  buttonPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }],
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  searchBox: {
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 14,
    marginBottom: 17,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    paddingVertical: 12,
  },
  videoRow: {
    minHeight: 82,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingVertical: 12,
  },
  videoRowPressed: {
    opacity: 0.7,
  },
  thumbnail: {
    width: 66,
    height: 58,
    borderRadius: 13,
    backgroundColor: "#233933",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbnailAlt: {
    backgroundColor: "#283544",
  },
  thumbnailWarm: {
    backgroundColor: "#3A3027",
  },
  thumbnailPlay: {
    position: "absolute",
    right: 5,
    bottom: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#0D1419D9",
    alignItems: "center",
    justifyContent: "center",
  },
  videoDetails: {
    flex: 1,
    gap: 5,
  },
  videoName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  videoMeta: {
    color: colors.muted,
    fontSize: 12,
  },
  emptyCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    backgroundColor: colors.surface,
    paddingHorizontal: 25,
    paddingTop: 34,
    paddingBottom: 26,
    marginTop: 9,
  },
  emptyArtwork: {
    alignSelf: "center",
    width: 90,
    height: 82,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 21,
  },
  artworkTile: {
    width: 70,
    height: 62,
    borderRadius: 20,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-8deg" }],
  },
  artworkPlay: {
    position: "absolute",
    right: 2,
    bottom: 1,
    width: 31,
    height: 31,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.4,
    textAlign: "center",
  },
  emptyBody: {
    maxWidth: 290,
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 9,
  },
  emptyButton: {
    minHeight: 48,
    borderRadius: 15,
    backgroundColor: colors.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 23,
  },
  emptybuttonbg: {
    backgroundColor: colors.accent,
    color: colors.accentText,
    borderRadius: 50,
    marginTop: 16,
  },
  emptyButtonText: {
    alignSelf: "center",
    color: colors.accentText,
    fontSize: 16,
    fontWeight: "700",
    margin: 12,
  },
  searchEmpty: {
    alignItems: "center",
    paddingTop: 48,
  },
  playerScreen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  playerHeader: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
    paddingHorizontal: 18,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  playerTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  headerSpacer: {
    width: 12,
  },
  videoView: {
    flex: 1,
    backgroundColor: "#000000",
  },
  playerFooter: {
    paddingHorizontal: 22,
    paddingVertical: 19,
    gap: 5,
  },
  playerFooterTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  playerFooterMeta: {
    color: colors.muted,
    fontSize: 12,
  },
});
