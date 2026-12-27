import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  getCameraUiMode,
  shouldMountCameraPreview,
  type CameraAppState,
} from '@/camera/lifecycle';
import { Card } from '@/components/card';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface VoluntaryCameraPreviewProps {
  settingEnabled: boolean;
  autoOpen?: boolean;
  onPreviewOpened?: () => void;
}

/**
 * Privacy-first optional live camera preview for voluntary water check-ins.
 *
 * Guarantees:
 * - Zero capture APIs called (no takePictureAsync, no recordAsync, no uploads).
 * - Audio is muted and Android RECORD_AUDIO is blocked in app.json.
 * - Immediately unmounts <CameraView> when closed, unfocused, or backgrounded.
 * - Visual alignment guide is a voluntary positioning cue only — never gates check-in.
 */
export function VoluntaryCameraPreview({
  settingEnabled,
  autoOpen = true,
  onPreviewOpened,
}: VoluntaryCameraPreviewProps) {
  const theme = useTheme();
  const [permission, requestPermission] = useCameraPermissions();

  // Auto-open immediately when the user enabled camera preview in Settings
  const [sessionExpanded, setSessionExpanded] = useState(settingEnabled && autoOpen);
  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [appState, setAppState] = useState<CameraAppState>(
    (AppState.currentState as CameraAppState) || 'active',
  );

  // Sync default expansion if setting toggles while mounted
  useEffect(() => {
    setSessionExpanded(settingEnabled && autoOpen);
  }, [settingEnabled, autoOpen]);

  // Notify parent when auto-opened with granted permission
  useEffect(() => {
    if (settingEnabled && autoOpen && permission?.granted && isScreenFocused && appState === 'active') {
      onPreviewOpened?.();
    }
  }, [settingEnabled, autoOpen, permission?.granted, isScreenFocused, appState, onPreviewOpened]);

  // Stop camera immediately whenever the Check-In screen loses navigation focus
  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => {
        setIsScreenFocused(false);
      };
    }, []),
  );

  // Stop camera immediately whenever the app moves to background or becomes inactive
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      setAppState(nextState as CameraAppState);
    });
    return () => subscription.remove();
  }, []);

  const permissionGranted = Boolean(permission?.granted);
  const input = {
    settingEnabled,
    sessionExpanded,
    isScreenFocused,
    appState,
    permissionGranted,
  };

  const uiMode = getCameraUiMode(input);
  const mountCamera = shouldMountCameraPreview(input);

  const handleOpenPreview = async () => {
    if (!permissionGranted && permission?.canAskAgain !== false) {
      const result = await requestPermission();
      setSessionExpanded(true);
      if (result.granted) {
        onPreviewOpened?.();
      }
      return;
    }

    setSessionExpanded(true);
    if (permissionGranted) {
      onPreviewOpened?.();
    }
  };

  return (
    <Card
      style={[
        styles.container,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}>
      <View style={styles.headerRow}>
        <View
          style={[
            styles.statusBadge,
            { backgroundColor: mountCamera ? theme.successSoft : theme.accentSoft },
          ]}>
          <Text
            style={[
              styles.statusBadgeText,
              { color: mountCamera ? theme.success : theme.accentText },
            ]}>
            {mountCamera ? 'Live Preview Active · No Recording' : 'Optional Camera Preview'}
          </Text>
        </View>
        {settingEnabled && sessionExpanded && (
          <Pressable onPress={() => setSessionExpanded(false)} hitSlop={8}>
            <Text style={[styles.toggleLink, { color: theme.accent }]}>Hide</Text>
          </Pressable>
        )}
      </View>

      {uiMode === 'setting_off' && (
        <Text style={[styles.copy, { color: theme.textSecondary }]}>
          Live camera preview is turned off. You can enable it anytime in Settings → Optional
          Accountability.
        </Text>
      )}

      {uiMode === 'ready_collapsed' && (
        <View style={styles.centeredBlock}>
          <Text style={[styles.copy, { color: theme.textSecondary }]}>
            Preview is hidden. Tap below to reopen your live mirror check-in.
          </Text>
          <Pressable
            onPress={handleOpenPreview}
            style={({ pressed }) => [
              styles.actionBtn,
              { backgroundColor: pressed ? theme.backgroundSelected : theme.accentSoft },
            ]}>
            <Text style={[styles.actionBtnText, { color: theme.accentText }]}>
              Open Live Preview
            </Text>
          </Pressable>
        </View>
      )}

      {uiMode === 'permission_required' && (
        <View style={styles.centeredBlock}>
          <Text style={[styles.copy, { color: theme.textSecondary }]}>
            {permission?.canAskAgain === false
              ? 'Camera permission is blocked in Android Settings. You can still confirm drinking water below.'
              : 'Allow optional camera permission so Check-In can auto-open your live mirror preview.'}
          </Text>
          {permission?.canAskAgain === false && Platform.OS !== 'web' ? (
            <Pressable
              onPress={() => Linking.openSettings().catch(() => {})}
              style={[styles.actionBtn, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.actionBtnText, { color: theme.accentText }]}>
                Open App Settings
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleOpenPreview}
              style={[styles.actionBtn, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.actionBtnText, { color: theme.accentText }]}>
                Allow Camera Access
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {uiMode === 'paused_background' && (
        <View style={[styles.pausedBox, { backgroundColor: theme.background }]}>
          <Text style={[styles.copy, { color: theme.textMuted }]}>
            Camera preview paused while the screen is inactive.
          </Text>
        </View>
      )}

      {mountCamera && (
        <View style={[styles.previewFrame, { borderColor: theme.border }]}>
          <CameraView style={styles.camera} facing="front" mute active />

          {/* Voluntary alignment guide overlay (visual cue only — no CV or recording) */}
          <View pointerEvents="none" style={styles.guideLayer}>
            <View style={styles.guideOval} />
            <Text style={styles.guideHint}>Optional guide: keep glass in frame</Text>
          </View>

          <View style={styles.previewOverlay}>
            <Text style={styles.previewOverlayText}>Live mirror only · Not saved or uploaded</Text>
          </View>
        </View>
      )}

      <Text style={[styles.privacyNote, { color: theme.textMuted }]}>
        Voluntary accountability only: no automatic motion verification is performed, because camera
        footage cannot reliably prove swallowing. No audio, photos, or videos are saved.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    gap: Spacing.two + 4,
    padding: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  toggleLink: {
    fontSize: 13,
    fontWeight: '700',
  },
  centeredBlock: {
    alignItems: 'center',
    gap: Spacing.two + 4,
    paddingVertical: Spacing.two,
  },
  copy: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  actionBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pausedBox: {
    height: 120,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  previewFrame: {
    width: '100%',
    height: 270,
    borderRadius: Radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: '#000000',
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  guideLayer: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  guideOval: {
    width: 148,
    height: 176,
    borderRadius: 90,
    borderWidth: 2,
    borderColor: 'rgba(125, 211, 252, 0.78)',
    borderStyle: 'dashed',
  },
  guideHint: {
    color: '#E0F2FE',
    fontSize: 11,
    fontWeight: '600',
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  previewOverlay: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  previewOverlayText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '600',
  },
  privacyNote: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
});
