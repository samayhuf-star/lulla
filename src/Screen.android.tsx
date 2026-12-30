// React Native's SafeAreaView is a plain View on Android, and Android always draws apps behind the
// system bars, so the insets are added here.
import React from 'react';
import { StatusBar, View, type ViewProps } from 'react-native';

/** Height of the three-button navigation bar, the tallest one. */
const NAV_BAR = 48;

export const SHEET_BOTTOM = NAV_BAR + 12;

// Two views on purpose: absolutely placed children ignore their own parent's padding.
export function SafeAreaView(props: ViewProps) {
  return (
    <View style={{ flex: 1, paddingTop: StatusBar.currentHeight ?? 24, paddingBottom: NAV_BAR }}>
      <View {...props} />
    </View>
  );
}
