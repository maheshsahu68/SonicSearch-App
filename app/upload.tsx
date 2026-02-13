import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import { fetch as expoFetch } from "expo/fetch";
import { File } from "expo-file-system";
import Colors from "@/constants/colors";
import { getApiUrl, queryClient } from "@/lib/query-client";

const C = Colors.dark;

export default function UploadScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 : insets.bottom;

  const [linkUrl, setLinkUrl] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    uri: string;
    size: number;
    mimeType: string;
  } | null>(null);

  const pickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["audio/*", "video/*"],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;

      const asset = result.assets[0];
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedFile({
        name: asset.name,
        uri: asset.uri,
        size: asset.size || 0,
        mimeType: asset.mimeType || "audio/mpeg",
      });
    } catch (error) {
      Alert.alert("Error", "Failed to pick file. Please try again.");
    }
  };

  const uploadFile = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      const file = new File(selectedFile.uri);
      formData.append("file", file);

      const baseUrl = getApiUrl();
      const url = new URL("/api/media/upload", baseUrl);

      const response = await expoFetch(url.toString(), {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Upload failed");
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/media"] });
      router.back();
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        "Upload Failed",
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setIsUploading(false);
    }
  };

  const submitLink = async () => {
    if (!linkUrl.trim()) return;

    const urlPattern = /^https?:\/\/.+/i;
    if (!urlPattern.test(linkUrl.trim())) {
      Alert.alert("Invalid URL", "Please enter a valid URL starting with http:// or https://");
      return;
    }

    setIsUploading(true);
    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/media/link", baseUrl);

      const response = await expoFetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: linkUrl.trim() }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to process link");
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["/api/media"] });
      router.back();
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        "Failed",
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={[styles.header, { paddingTop: topInset + 12 }]}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
          style={styles.closeButton}
        >
          <Ionicons name="close" size={24} color={C.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Add Media</Text>
        <View style={styles.closeButton} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 20 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: C.tint + "18" }]}>
              <Ionicons name="cloud-upload" size={20} color={C.tint} />
            </View>
            <Text style={styles.sectionTitle}>Upload File</Text>
          </View>
          <Text style={styles.sectionDesc}>
            Select an audio or video file from your device
          </Text>

          {selectedFile ? (
            <View style={styles.filePreview}>
              <View style={styles.fileInfo}>
                <Ionicons
                  name={selectedFile.mimeType.startsWith("video") ? "videocam" : "musical-notes"}
                  size={20}
                  color={C.tint}
                />
                <View style={styles.fileDetails}>
                  <Text style={styles.fileName} numberOfLines={1}>
                    {selectedFile.name}
                  </Text>
                  <Text style={styles.fileSize}>
                    {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
                  </Text>
                </View>
                <Pressable
                  onPress={() => setSelectedFile(null)}
                  style={styles.removeFile}
                >
                  <Ionicons name="close-circle" size={22} color={C.textTertiary} />
                </Pressable>
              </View>
              <Pressable
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed && styles.actionButtonPressed,
                  isUploading && styles.actionButtonDisabled,
                ]}
                onPress={uploadFile}
                disabled={isUploading}
              >
                <LinearGradient
                  colors={[C.tint, "#00B894"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.actionButtonGradient}
                >
                  {isUploading ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <>
                      <Ionicons name="sparkles" size={18} color="#FFF" />
                      <Text style={styles.actionButtonText}>Analyze with AI</Text>
                    </>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={({ pressed }) => [
                styles.dropZone,
                pressed && styles.dropZonePressed,
              ]}
              onPress={pickFile}
            >
              <View style={styles.dropZoneInner}>
                <Feather name="upload" size={28} color={C.textTertiary} />
                <Text style={styles.dropZoneText}>Tap to select file</Text>
                <Text style={styles.dropZoneHint}>
                  MP3, WAV, MP4, MOV, WebM (max 50MB)
                </Text>
              </View>
            </Pressable>
          )}
        </View>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OR</Text>
          <View style={styles.dividerLine} />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: C.accent + "18" }]}>
              <Ionicons name="link" size={20} color={C.accent} />
            </View>
            <Text style={styles.sectionTitle}>Paste Link</Text>
          </View>
          <Text style={styles.sectionDesc}>
            YouTube, Instagram, Facebook, or any media URL
          </Text>

          <View style={styles.linkInput}>
            <Ionicons name="globe-outline" size={18} color={C.textTertiary} />
            <TextInput
              style={styles.textInput}
              placeholder="https://youtube.com/watch?v=..."
              placeholderTextColor={C.textTertiary}
              value={linkUrl}
              onChangeText={setLinkUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={submitLink}
            />
            {linkUrl.length > 0 && (
              <Pressable onPress={() => setLinkUrl("")}>
                <Ionicons name="close-circle" size={18} color={C.textTertiary} />
              </Pressable>
            )}
          </View>

          {linkUrl.trim().length > 0 && (
            <Pressable
              style={({ pressed }) => [
                styles.actionButton,
                pressed && styles.actionButtonPressed,
                isUploading && styles.actionButtonDisabled,
              ]}
              onPress={submitLink}
              disabled={isUploading}
            >
              <LinearGradient
                colors={[C.accent, "#2563EB"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.actionButtonGradient}
              >
                {isUploading ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="arrow-forward" size={18} color="#FFF" />
                    <Text style={styles.actionButtonText}>Process Link</Text>
                  </>
                )}
              </LinearGradient>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  closeButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  content: {
    paddingHorizontal: 20,
    gap: 24,
  },
  section: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  sectionDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    marginLeft: 46,
    marginTop: -4,
  },
  dropZone: {
    borderWidth: 2,
    borderColor: C.border,
    borderStyle: "dashed",
    borderRadius: 16,
    overflow: "hidden",
  },
  dropZonePressed: {
    borderColor: C.tint,
    backgroundColor: C.tint + "08",
  },
  dropZoneInner: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    gap: 8,
  },
  dropZoneText: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    color: C.textSecondary,
  },
  dropZoneHint: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textTertiary,
  },
  filePreview: {
    backgroundColor: C.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.tint + "30",
    gap: 12,
  },
  fileInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  fileDetails: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.text,
  },
  fileSize: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    marginTop: 2,
  },
  removeFile: {
    padding: 4,
  },
  actionButton: {
    borderRadius: 12,
    overflow: "hidden",
  },
  actionButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
  actionButtonGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    gap: 8,
  },
  actionButtonText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: C.border,
  },
  dividerText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: C.textTertiary,
    letterSpacing: 1,
  },
  linkInput: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.text,
    paddingVertical: 0,
  },
});
