export type CameraAppState = 'active' | 'background' | 'inactive' | 'unknown' | 'extension';

export interface CameraMountInput {
  /** Whether the user turned on the optional camera preview setting. */
  settingEnabled: boolean;
  /** Whether the user has toggled the preview open on the Check-In screen. */
  sessionExpanded: boolean;
  /** Whether the Check-In screen currently has navigation focus. */
  isScreenFocused: boolean;
  /** Current React Native AppState value. */
  appState: CameraAppState;
  /** Whether camera permission is granted. */
  permissionGranted: boolean;
}

export type CameraUiMode =
  | 'setting_off'
  | 'ready_collapsed'
  | 'permission_required'
  | 'paused_background'
  | 'active_preview';

/**
 * Determines strictly whether the native `<CameraView>` should be mounted.
 *
 * Privacy & battery guarantee: camera hardware is ONLY active when ALL five
 * conditions are simultaneously true.
 */
export function shouldMountCameraPreview(input: CameraMountInput): boolean {
  return (
    input.settingEnabled &&
    input.sessionExpanded &&
    input.isScreenFocused &&
    input.appState === 'active' &&
    input.permissionGranted
  );
}

/**
 * Returns the UI mode rendered inside the Check-In camera card so users always
 * see an honest explanation of whether the camera is off, paused, or live.
 */
export function getCameraUiMode(input: CameraMountInput): CameraUiMode {
  if (!input.settingEnabled) {
    return 'setting_off';
  }
  if (!input.sessionExpanded) {
    return 'ready_collapsed';
  }
  if (!input.permissionGranted) {
    return 'permission_required';
  }
  if (!input.isScreenFocused || input.appState !== 'active') {
    return 'paused_background';
  }
  return 'active_preview';
}
