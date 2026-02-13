import React, { useState, useCallback, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
  Modal,
  Animated,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { apiRequest, queryClient } from "@/lib/query-client";
import type { MediaItem, KeywordResult } from "@/lib/types";

const C = Colors.dark;

type TabType = "transcript" | "summary" | "search";

function SensitiveWarningModal({
  visible,
  words,
  onContinue,
  onDismiss,
}: {
  visible: boolean;
  words: string[];
  onContinue: () => void;
  onDismiss: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={[styles.warningIcon, { backgroundColor: C.warning + "20" }]}>
            <Ionicons name="warning" size={32} color={C.warning} />
          </View>
          <Text style={styles.modalTitle}>Sensitive Content Detected</Text>
          <Text style={styles.modalDesc}>
            This transcript contains potentially sensitive keywords:
          </Text>
          <View style={styles.sensitiveList}>
            {words.map((w, i) => (
              <View key={i} style={styles.sensitiveBadge}>
                <Text style={styles.sensitiveBadgeText}>{w}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.modalHint}>
            Please review the content carefully before sharing.
          </Text>
          <View style={styles.modalActions}>
            <Pressable
              style={({ pressed }) => [styles.modalButtonSecondary, pressed && { opacity: 0.7 }]}
              onPress={onDismiss}
            >
              <Text style={styles.modalButtonSecondaryText}>Go Back</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.modalButtonPrimary, pressed && { opacity: 0.7 }]}
              onPress={onContinue}
            >
              <Text style={styles.modalButtonPrimaryText}>View Anyway</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function SearchResultItem({
  result,
  index,
}: {
  result: KeywordResult["occurrences"][0];
  index: number;
}) {
  return (
    <View style={styles.searchResult}>
      <View style={styles.searchResultHeader}>
        <View style={styles.searchResultBadge}>
          <Text style={styles.searchResultBadgeText}>#{index + 1}</Text>
        </View>
        {result.approximateTimestamp !== undefined && (
          <Text style={styles.searchTimestamp}>
            ~{Math.floor(result.approximateTimestamp / 60)}:
            {String(result.approximateTimestamp % 60).padStart(2, "0")}
          </Text>
        )}
      </View>
      <Text style={styles.searchResultText}>"{result.text}"</Text>
    </View>
  );
}

export default function DetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 : insets.bottom;

  const [activeTab, setActiveTab] = useState<TabType>("transcript");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<KeywordResult | null>(null);
  const [showSensitiveWarning, setShowSensitiveWarning] = useState(false);
  const [sensitiveAcknowledged, setSensitiveAcknowledged] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const { data: item, isLoading } = useQuery<MediaItem>({
    queryKey: ["/api/media", id],
    refetchInterval: (query) => {
      const data = query.state.data as MediaItem | undefined;
      if (data && (data.status === "processing" || data.status === "uploading")) {
        return 3000;
      }
      return false;
    },
  });

  const searchMutation = useMutation({
    mutationFn: async (keyword: string) => {
      const res = await apiRequest("POST", `/api/media/${id}/search`, { keyword });
      return (await res.json()) as KeywordResult;
    },
    onSuccess: (data) => {
      setSearchResults(data);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    },
    onError: () => {
      Alert.alert("Search Failed", "Could not search the transcript.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/media/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/media"] });
      router.back();
    },
  });

  const handleSearch = useCallback(() => {
    if (searchQuery.trim().length === 0) return;
    searchMutation.mutate(searchQuery.trim());
  }, [searchQuery]);

  const handleDelete = () => {
    Alert.alert(
      "Delete Media",
      "Are you sure you want to delete this item? This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteMutation.mutate(),
        },
      ]
    );
  };

  React.useEffect(() => {
    if (
      item &&
      item.sensitiveWords &&
      item.sensitiveWords.length > 0 &&
      !sensitiveAcknowledged
    ) {
      setShowSensitiveWarning(true);
    }
  }, [item?.sensitiveWords]);

  const hasSensitive = item?.sensitiveWords && item.sensitiveWords.length > 0;
  const uniqueSensitiveWords = hasSensitive
    ? [...new Set(item.sensitiveWords!.map((sw) => sw.word))]
    : [];

  if (isLoading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={C.tint} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>Media not found</Text>
        <Pressable onPress={() => router.back()} style={styles.backLink}>
          <Text style={styles.backLinkText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const isProcessing = item.status === "processing" || item.status === "uploading";

  const getTypeIcon = () => {
    if (item.type === "video") return "videocam" as const;
    if (item.type === "link") return "link" as const;
    return "musical-notes" as const;
  };

  const getTypeColor = () => {
    if (item.type === "video") return C.accent;
    if (item.type === "link") return C.warning;
    return C.tint;
  };

  const highlightText = (text: string) => {
    if (!hasSensitive || sensitiveAcknowledged) return text;
    return text;
  };

  return (
    <View style={styles.container}>
      <SensitiveWarningModal
        visible={showSensitiveWarning}
        words={uniqueSensitiveWords}
        onContinue={() => {
          setSensitiveAcknowledged(true);
          setShowSensitiveWarning(false);
        }}
        onDismiss={() => {
          setShowSensitiveWarning(false);
          router.back();
        }}
      />

      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
          style={styles.headerButton}
        >
          <Ionicons name="chevron-back" size={24} color={C.text} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {item.title}
          </Text>
        </View>
        <Pressable onPress={handleDelete} style={styles.headerButton}>
          <Feather name="trash-2" size={20} color={C.error} />
        </Pressable>
      </View>

      <View style={styles.mediaInfo}>
        <View style={[styles.mediaTypeIcon, { backgroundColor: getTypeColor() + "18" }]}>
          <Ionicons name={getTypeIcon()} size={20} color={getTypeColor()} />
        </View>
        <View style={styles.mediaDetails}>
          <Text style={styles.mediaFileName} numberOfLines={1}>
            {item.fileName || item.sourceUrl || item.title}
          </Text>
          <View style={styles.mediaMeta}>
            {item.fileSize && (
              <Text style={styles.metaText}>
                {(item.fileSize / (1024 * 1024)).toFixed(1)} MB
              </Text>
            )}
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor:
                    item.status === "completed"
                      ? C.success + "18"
                      : item.status === "error"
                      ? C.error + "18"
                      : C.processing + "18",
                },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      item.status === "completed"
                        ? C.success
                        : item.status === "error"
                        ? C.error
                        : C.processing,
                  },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      item.status === "completed"
                        ? C.success
                        : item.status === "error"
                        ? C.error
                        : C.processing,
                  },
                ]}
              >
                {item.status === "completed"
                  ? "Analyzed"
                  : item.status === "error"
                  ? "Failed"
                  : "Processing"}
              </Text>
            </View>
            {hasSensitive && (
              <View style={[styles.statusPill, { backgroundColor: C.warning + "18" }]}>
                <Ionicons name="warning" size={11} color={C.warning} />
                <Text style={[styles.statusText, { color: C.warning }]}>
                  {uniqueSensitiveWords.length} sensitive
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {isProcessing ? (
        <View style={[styles.processingContainer]}>
          <View style={styles.processingAnimation}>
            <ActivityIndicator size="large" color={C.processing} />
          </View>
          <Text style={styles.processingTitle}>Analyzing your media</Text>
          <Text style={styles.processingDesc}>
            Transcribing audio, generating summary, and scanning for sensitive content...
          </Text>
        </View>
      ) : item.status === "error" ? (
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={48} color={C.error} />
          <Text style={styles.errorTitle}>Processing Failed</Text>
          <Text style={styles.errorDesc}>
            {item.errorMessage || "An error occurred while processing this media."}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.tabBar}>
            {(["transcript", "summary", "search"] as TabType[]).map((tab) => (
              <Pressable
                key={tab}
                style={[styles.tab, activeTab === tab && styles.tabActive]}
                onPress={() => {
                  setActiveTab(tab);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
              >
                <Ionicons
                  name={
                    tab === "transcript"
                      ? "document-text"
                      : tab === "summary"
                      ? "sparkles"
                      : "search"
                  }
                  size={16}
                  color={activeTab === tab ? C.tint : C.textTertiary}
                />
                <Text
                  style={[
                    styles.tabText,
                    activeTab === tab && styles.tabTextActive,
                  ]}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>

          <ScrollView
            style={styles.tabContent}
            contentContainerStyle={{ paddingBottom: bottomInset + 20 }}
            showsVerticalScrollIndicator={false}
          >
            {activeTab === "transcript" && (
              <View style={styles.contentSection}>
                {item.transcript ? (
                  <>
                    <View style={styles.contentHeader}>
                      <Text style={styles.contentTitle}>Full Transcript</Text>
                      <Text style={styles.contentCount}>
                        {item.transcript.split(/\s+/).length} words
                      </Text>
                    </View>
                    <View style={styles.transcriptCard}>
                      <Text style={styles.transcriptText} selectable>
                        {item.transcript}
                      </Text>
                    </View>

                    {hasSensitive && (
                      <View style={styles.sensitiveSection}>
                        <View style={styles.sensitiveSectionHeader}>
                          <Ionicons name="shield" size={16} color={C.warning} />
                          <Text style={styles.sensitiveSectionTitle}>
                            Sensitive Content Found
                          </Text>
                        </View>
                        <View style={styles.sensitiveTagsWrap}>
                          {uniqueSensitiveWords.map((word, i) => (
                            <View key={i} style={styles.sensitiveTag}>
                              <Ionicons name="warning" size={11} color={C.warning} />
                              <Text style={styles.sensitiveTagText}>{word}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    )}
                  </>
                ) : (
                  <Text style={styles.noContent}>No transcript available</Text>
                )}
              </View>
            )}

            {activeTab === "summary" && (
              <View style={styles.contentSection}>
                {item.summary ? (
                  <>
                    <View style={styles.contentHeader}>
                      <Text style={styles.contentTitle}>AI Summary</Text>
                      <View style={styles.aiBadge}>
                        <Ionicons name="sparkles" size={12} color={C.tint} />
                        <Text style={styles.aiBadgeText}>AI Generated</Text>
                      </View>
                    </View>
                    <LinearGradient
                      colors={[C.tint + "08", C.accent + "05"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.summaryCard}
                    >
                      <Text style={styles.summaryText} selectable>
                        {item.summary}
                      </Text>
                    </LinearGradient>
                  </>
                ) : (
                  <Text style={styles.noContent}>No summary available</Text>
                )}
              </View>
            )}

            {activeTab === "search" && (
              <View style={styles.contentSection}>
                <View style={styles.contentHeader}>
                  <Text style={styles.contentTitle}>Keyword Search</Text>
                </View>

                <View style={styles.searchBar}>
                  <Ionicons name="search" size={18} color={C.textTertiary} />
                  <TextInput
                    ref={inputRef}
                    style={styles.searchInput}
                    placeholder="Search in transcript..."
                    placeholderTextColor={C.textTertiary}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    returnKeyType="search"
                    onSubmitEditing={handleSearch}
                    autoCapitalize="none"
                  />
                  {searchQuery.length > 0 && (
                    <Pressable
                      onPress={() => {
                        setSearchQuery("");
                        setSearchResults(null);
                      }}
                    >
                      <Ionicons name="close-circle" size={18} color={C.textTertiary} />
                    </Pressable>
                  )}
                  <Pressable
                    style={[
                      styles.searchButton,
                      searchQuery.trim().length === 0 && styles.searchButtonDisabled,
                    ]}
                    onPress={handleSearch}
                    disabled={searchQuery.trim().length === 0 || searchMutation.isPending}
                  >
                    {searchMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Ionicons name="arrow-forward" size={16} color="#FFF" />
                    )}
                  </Pressable>
                </View>

                {searchResults && (
                  <View style={styles.searchResultsContainer}>
                    <Text style={styles.searchResultsHeader}>
                      {searchResults.occurrences.length} result
                      {searchResults.occurrences.length !== 1 ? "s" : ""} for "
                      {searchResults.keyword}"
                    </Text>
                    {searchResults.occurrences.length === 0 ? (
                      <View style={styles.noResults}>
                        <Feather name="search" size={24} color={C.textTertiary} />
                        <Text style={styles.noResultsText}>
                          No matches found in the transcript
                        </Text>
                      </View>
                    ) : (
                      searchResults.occurrences.map((occ, i) => (
                        <SearchResultItem key={i} result={occ} index={i} />
                      ))
                    )}
                  </View>
                )}

                {!searchResults && (
                  <View style={styles.searchHint}>
                    <MaterialCommunityIcons
                      name="text-search"
                      size={40}
                      color={C.textTertiary}
                    />
                    <Text style={styles.searchHintText}>
                      Search for any keyword to find where it appears in the transcript
                    </Text>
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  centered: {
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  headerButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  mediaInfo: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  mediaTypeIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  mediaDetails: {
    flex: 1,
    gap: 4,
  },
  mediaFileName: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: C.textSecondary,
  },
  mediaMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  metaText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  statusText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },
  processingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    gap: 16,
  },
  processingAnimation: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.processing + "12",
    justifyContent: "center",
    alignItems: "center",
  },
  processingTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  processingDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    gap: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: C.error,
  },
  errorDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
  errorText: {
    fontSize: 16,
    fontFamily: "Inter_500Medium",
    color: C.textSecondary,
  },
  backLink: {
    marginTop: 12,
    padding: 8,
  },
  backLinkText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.tint,
  },
  tabBar: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 6,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: C.surface,
  },
  tabActive: {
    backgroundColor: C.tint + "15",
    borderWidth: 1,
    borderColor: C.tint + "30",
  },
  tabText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: C.textTertiary,
  },
  tabTextActive: {
    color: C.tint,
  },
  tabContent: {
    flex: 1,
  },
  contentSection: {
    padding: 16,
    gap: 12,
  },
  contentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  contentTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  contentCount: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
  },
  transcriptCard: {
    backgroundColor: C.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  transcriptText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.text,
    lineHeight: 22,
  },
  sensitiveSection: {
    backgroundColor: C.warning + "08",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.warning + "20",
    gap: 10,
  },
  sensitiveSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sensitiveSectionTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: C.warning,
  },
  sensitiveTagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  sensitiveTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: C.warning + "15",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  sensitiveTagText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: C.warning,
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: C.tint + "12",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  aiBadgeText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: C.tint,
  },
  summaryCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: C.tint + "15",
  },
  summaryText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: C.text,
    lineHeight: 24,
  },
  noContent: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
    textAlign: "center",
    paddingVertical: 40,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: C.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.text,
    paddingVertical: 10,
  },
  searchButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: C.tint,
    justifyContent: "center",
    alignItems: "center",
  },
  searchButtonDisabled: {
    opacity: 0.4,
  },
  searchResultsContainer: {
    gap: 8,
  },
  searchResultsHeader: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: C.textSecondary,
  },
  searchResult: {
    backgroundColor: C.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    gap: 8,
  },
  searchResultHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  searchResultBadge: {
    backgroundColor: C.tint + "15",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  searchResultBadgeText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: C.tint,
  },
  searchTimestamp: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: C.accent,
  },
  searchResultText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    lineHeight: 19,
    fontStyle: "italic" as const,
  },
  noResults: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 8,
  },
  noResultsText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
    textAlign: "center",
  },
  searchHint: {
    alignItems: "center",
    paddingVertical: 32,
    gap: 12,
  },
  searchHintText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
    textAlign: "center",
    maxWidth: 240,
    lineHeight: 19,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
  },
  modalContent: {
    backgroundColor: C.surface,
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  warningIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: C.text,
    textAlign: "center",
  },
  modalDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    textAlign: "center",
  },
  sensitiveList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
  },
  sensitiveBadge: {
    backgroundColor: C.warning + "18",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  sensitiveBadgeText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: C.warning,
  },
  modalHint: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
    textAlign: "center",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
    width: "100%",
  },
  modalButtonSecondary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: C.surfaceElevated,
    alignItems: "center",
  },
  modalButtonSecondaryText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: C.textSecondary,
  },
  modalButtonPrimary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: C.warning,
    alignItems: "center",
  },
  modalButtonPrimaryText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#000",
  },
});
