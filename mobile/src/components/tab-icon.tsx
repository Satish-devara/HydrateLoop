import React from 'react';
import { StyleSheet, View, type ColorValue } from 'react-native';

interface TabIconProps {
  name: 'dashboard' | 'history' | 'insights' | 'settings';
  color: ColorValue;
}

/**
 * Minimal geometric icons rendered with native Views so tabs look crisp
 * across Android, iOS, and Web without extra font dependencies.
 */
export function TabIcon({ name, color }: TabIconProps) {
  if (name === 'dashboard') {
    return (
      <View style={styles.box}>
        <View style={[styles.dropTip, { borderBottomColor: color }]} />
        <View style={[styles.dropBase, { backgroundColor: color }]} />
      </View>
    );
  }

  if (name === 'history') {
    return (
      <View style={[styles.box, styles.historyRow]}>
        <View style={[styles.bar, styles.barShort, { backgroundColor: color }]} />
        <View style={[styles.bar, styles.barTall, { backgroundColor: color }]} />
        <View style={[styles.bar, styles.barMid, { backgroundColor: color }]} />
      </View>
    );
  }

  if (name === 'insights') {
    return (
      <View style={styles.box}>
        <View style={[styles.diamond, { borderColor: color }]} />
        <View style={[styles.diamondDot, { backgroundColor: color }]} />
      </View>
    );
  }

  return (
    <View style={[styles.box, styles.settingsCol]}>
      <View style={[styles.sliderTrack, { backgroundColor: color }]}>
        <View style={[styles.sliderKnobLeft, { backgroundColor: color }]} />
      </View>
      <View style={[styles.sliderTrack, { backgroundColor: color }]}>
        <View style={[styles.sliderKnobRight, { backgroundColor: color }]} />
      </View>
      <View style={[styles.sliderTrack, { backgroundColor: color }]}>
        <View style={[styles.sliderKnobMid, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginBottom: -3,
  },
  dropBase: {
    width: 12,
    height: 11,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    paddingBottom: 2,
  },
  bar: {
    width: 4,
    borderRadius: 2,
  },
  barShort: {
    height: 9,
  },
  barTall: {
    height: 17,
  },
  barMid: {
    height: 13,
  },
  diamond: {
    width: 14,
    height: 14,
    borderWidth: 2,
    borderRadius: 3,
    transform: [{ rotate: '45deg' }],
    position: 'absolute',
  },
  diamondDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  settingsCol: {
    gap: 5,
  },
  sliderTrack: {
    width: 18,
    height: 2,
    borderRadius: 1,
    position: 'relative',
  },
  sliderKnobLeft: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 3,
    top: -1.5,
    left: 2,
  },
  sliderKnobRight: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 3,
    top: -1.5,
    right: 2,
  },
  sliderKnobMid: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 3,
    top: -1.5,
    left: 7,
  },
});
