import React, { useCallback, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  Pressable,
  RefreshControl,
  Platform,
  ActivityIndicator,
} from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { getApiUrl } from "@/lib/query-client";
import { queryClient } from "@/lib/query-client";
import type { MediaItem } from "@/lib/types";

const C = Colors.dark;

function MediaCard({ item }: { item: MediaItem }) {
  const isProcessing = item.status === "processing" || item.status === "uploading";
  const isError = item.status === "error";

  const getStatusColor = () => {
    if (isProcessing) return C.processing;
    if (isError) return C.error;
    return C.success;
  };

  const getStatusText = () => {
    if (item.status === "uploading") return "Uploading";
    if (item.status === "processing") return "Processing";
    if (item.status === "error") return "Failed";
    return "Ready";
  };

  const getTypeIcon = (): { name: keyof typeof Ionicons.glyphMap; color: string } => {
    if (item.type === "video") return { name: "videocam", color: C.accent };
    if (item.type === "link") return { name: "link", color: C.warning };
    return { name: "musical-notes", color: C.tint };
  };

  const typeIcon = getTypeIcon();

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
        isError && styles.cardError,
      ]}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push({ pathname: "/detail/[id]", params: { id: item.id } });
      }}
      disabled={isProcessing}
    >
      <View style={[styles.cardIcon, { backgroundColor: typeIcon.color + "18" }]}>
        <Ionicons name={typeIcon.name} size={22} color={typeIcon.color} />
      </View>
      <View style={styles.cardContent}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <View style={styles.cardMeta}>
          <View style={[styles.statusDot, { backgroundColor: getStatusColor() }]} />
          <Text style={[styles.cardStatus, { color: getStatusColor() }]}>
            {getStatusText()}
          </Text>
          {item.fileSize && (
            <Text style={styles.cardSize}>
              {(item.fileSize / (1024 * 1024)).toFixed(1)} MB
            </Text>
          )}
        </View>
        {item.summary && !isProcessing && (
          <Text style={styles.cardSummary} numberOfLines={2}>
            {item.summary}
          </Text>
        )}
      </View>
      {isProcessing ? (
        <ActivityIndicator size="small" color={C.processing} />
      ) : (
        <Feather name="chevron-right" size={20} color={C.textTertiary} />
      )}
    </Pressable>
  );
}

function EmptyState() {
  return (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconContainer}>
        <Ionicons name="search" size={48} color={C.textTertiary} />
      </View>
      <Text style={styles.emptyTitle}>No media yet</Text>
      <Text style={styles.emptyText}>
        Upload audio or video files to get AI-powered transcripts, summaries, and keyword search.
      </Text>
    </View>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 : insets.bottom;

  const { data: media, isLoading, refetch } = useQuery<MediaItem[]>({
    queryKey: ["/api/media"],
    refetchInterval: 5000,
  });

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const hasProcessing = media?.some(
    (m) => m.status === "processing" || m.status === "uploading"
  );

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={["#0F1528", "#0A0E1A"]}
        style={[styles.header, { paddingTop: topInset + 12 }]}
      >
        <View style={styles.headerContent}>
          <View>
            <Text style={styles.headerTitle}>SonicSearch</Text>
            <Text style={styles.headerSubtitle}>
              {media?.length
                ? `${media.length} media file${media.length !== 1 ? "s" : ""}`
                : "AI-powered audio analysis"}
            </Text>
          </View>
          {hasProcessing && (
            <View style={styles.processingBadge}>
              <ActivityIndicator size="small" color={C.processing} />
            </View>
          )}
        </View>
      </LinearGradient>

      <FlatList
        data={media || []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <MediaCard item={item} />}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: bottomInset + 80 },
          (!media || media.length === 0) && styles.listEmpty,
        ]}
        ListEmptyComponent={isLoading ? null : <EmptyState />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.tint}
          />
        }
        showsVerticalScrollIndicator={false}
        scrollEnabled={!!media && media.length > 0}
      />

      <Pressable
        style={({ pressed }) => [
          styles.fab,
          { bottom: bottomInset + 20 },
          pressed && styles.fabPressed,
        ]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.push("/upload");
        }}
      >
        <LinearGradient
          colors={[C.tint, "#00B894"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fabGradient}
        >
          <Ionicons name="add" size={28} color="#FFF" />
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: C.text,
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    marginTop: 2,
  },
  processingBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.processing + "18",
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 10,
  },
  listEmpty: {
    flex: 1,
    justifyContent: "center",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    gap: 12,
  },
  cardPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],
  },
  cardError: {
    borderColor: C.error + "40",
  },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  cardMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  cardStatus: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  cardSize: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
  },
  cardSummary: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    lineHeight: 17,
    marginTop: 2,
  },
  emptyContainer: {
    alignItems: "center",
    paddingHorizontal: 40,
    gap: 12,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: C.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    shadowColor: C.tint,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  fabPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.92 }],
  },
  fabGradient: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
});
