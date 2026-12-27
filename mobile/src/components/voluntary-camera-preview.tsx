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
  onPreviewOpened?: () => void;
}

/**
 * Privacy-first optional live camera preview for voluntary water check-ins.
 *
 * Guarantees:
 * - Zero capture APIs called (no takePictureAsync, no recordAsync, no uploads).
 * - Audio is muted and Android RECORD_AUDIO is blocked in app.json.
 * - Immediately unmounts <CameraView> when closed, unfocused, or backgrounded.
 */
export function VoluntaryCameraPreview({
  settingEnabled,
  onPreviewOpened,
}: VoluntaryCameraPreviewProps) {
  const theme = useTheme();
  const [permission, requestPermission] = useCameraPermissions();

  const [sessionExpanded, setSessionExpanded] = useState(false);
  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [appState, setAppState] = useState<CameraAppState>(
    (AppState.currentState as CameraAppState) || 'active',
  );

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
      if (result.granted) {
        setSessionExpanded(true);
        onPreviewOpened?.();
      } else {
        setSessionExpanded(true);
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
        <View style={[styles.statusBadge, { backgroundColor: mountCamera ? theme.successSoft : theme.accentSoft }]}>
          <Text
            style={[
              styles.statusBadgeText,
              { color: mountCamera ? theme.success : theme.accentText },
            ]}>
            {mountCamera ? 'Live Preview Active · No Recording' : 'Optional Camera Preview'}
          </Text>
        </View>
        {sessionExpanded && (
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
            Camera stays off until you tap below. No photo or video is ever captured.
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
              : 'Allow optional camera permission to show a live mirror preview while you drink water.'}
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
          <CameraView
            style={styles.camera}
            facing="front"
            mute
            active
          />
          <View style={styles.previewOverlay}>
            <Text style={styles.previewOverlayText}>Live mirror only · Not saved</Text>
          </View>
        </View>
      )}

      <Text style={[styles.privacyNote, { color: theme.textMuted }]}>
        Voluntary accountability only: camera footage cannot verify swallowing. HydrateLoop requests
        no microphone permission and never saves or uploads media.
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
    height: 260,
    borderRadius: Radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: '#000000',
    position: 'relative',
  },
  camera: {
    flex: 1,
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
