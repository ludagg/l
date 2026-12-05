import React from 'react';
import { Text, TextStyle, View, ViewStyle } from 'react-native';
import { c } from '../theme';

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[{ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 16, marginBottom: 12 }, style]}>{children}</View>
);
export const T = ({ children, style }: { children: React.ReactNode; style?: TextStyle }) => <Text style={[{ color: c.text, fontSize: 15 }, style]}>{children}</Text>;
export const Dim = ({ children, style }: { children: React.ReactNode; style?: TextStyle }) => <T style={{ color: c.dim, fontSize: 13, ...style }}>{children}</T>;
