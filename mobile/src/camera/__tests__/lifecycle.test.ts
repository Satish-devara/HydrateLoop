import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  getCameraUiMode,
  shouldMountCameraPreview,
  type CameraMountInput,
} from '../lifecycle.ts';

const ACTIVE_INPUT: CameraMountInput = {
  settingEnabled: true,
  sessionExpanded: true,
  isScreenFocused: true,
  appState: 'active',
  permissionGranted: true,
};

describe('Voluntary camera lifecycle rules', () => {
  it('mounts the camera ONLY when every required condition is true', () => {
    assert.equal(shouldMountCameraPreview(ACTIVE_INPUT), true);
    assert.equal(getCameraUiMode(ACTIVE_INPUT), 'active_preview');
  });

  it('unmounts immediately when setting is off', () => {
    const input: CameraMountInput = { ...ACTIVE_INPUT, settingEnabled: false };
    assert.equal(shouldMountCameraPreview(input), false);
    assert.equal(getCameraUiMode(input), 'setting_off');
  });

  it('keeps camera off until user explicitly expands preview in Check-In', () => {
    const input: CameraMountInput = { ...ACTIVE_INPUT, sessionExpanded: false };
    assert.equal(shouldMountCameraPreview(input), false);
    assert.equal(getCameraUiMode(input), 'ready_collapsed');
  });

  it('unmounts immediately when camera permission is missing', () => {
    const input: CameraMountInput = { ...ACTIVE_INPUT, permissionGranted: false };
    assert.equal(shouldMountCameraPreview(input), false);
    assert.equal(getCameraUiMode(input), 'permission_required');
  });

  it('unmounts immediately when screen loses focus or app backgrounds', () => {
    const unfocused: CameraMountInput = { ...ACTIVE_INPUT, isScreenFocused: false };
    const backgrounded: CameraMountInput = { ...ACTIVE_INPUT, appState: 'background' };
    const inactive: CameraMountInput = { ...ACTIVE_INPUT, appState: 'inactive' };

    assert.equal(shouldMountCameraPreview(unfocused), false);
    assert.equal(getCameraUiMode(unfocused), 'paused_background');

    assert.equal(shouldMountCameraPreview(backgrounded), false);
    assert.equal(getCameraUiMode(backgrounded), 'paused_background');

    assert.equal(shouldMountCameraPreview(inactive), false);
    assert.equal(getCameraUiMode(inactive), 'paused_background');
  });
});
