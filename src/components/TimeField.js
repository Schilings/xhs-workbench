// 跨平台时间选择器（HH:mm）
// Web：用 createElement 直接渲染原生 <input type="time">
// Android/iOS：点击弹出系统时间选择器（@react-native-community/datetimepicker）
import React, { useState } from 'react';
import { Platform, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors } from '../theme';

function WebTimeField({ value, onChange, placeholder }) {
  const inputRef = React.useRef(null);
  return (
    <View style={styles.webWrapper}>
      {React.createElement('input', {
        ref: inputRef,
        type: 'time',
        value: value || '',
        onChange: (e) => onChange(e.target.value),
        style: {
          width: '100%',
          height: 42,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 8,
          paddingHorizontal: 12,
          fontSize: 14,
          backgroundColor: colors.white,
          color: colors.text,
          outline: 'none',
          fontFamily: 'inherit',
        },
      })}
    </View>
  );
}

function NativeTimeField({ value, onChange, placeholder }) {
  const [show, setShow] = useState(false);
  const DateTimePicker = require('@react-native-community/datetimepicker').default;

  const current = value ? new Date('2000-01-01T' + value + ':00') : new Date();
  const fmt = (d) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  return (
    <View>
      <TouchableOpacity style={styles.input} onPress={() => setShow(true)} activeOpacity={0.8}>
        <Text style={value ? styles.valueText : styles.placeholderText}>{value || placeholder}</Text>
      </TouchableOpacity>
      {show && (
        <DateTimePicker
          value={current}
          mode="time"
          display="default"
          onChange={(e, d) => {
            setShow(false);
            if (d) onChange(fmt(d));
          }}
        />
      )}
    </View>
  );
}

export default function TimeField(props) {
  return Platform.OS === 'web' ? <WebTimeField {...props} /> : <NativeTimeField {...props} />;
}

const styles = StyleSheet.create({
  webWrapper: {},
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: colors.white,
    color: colors.text,
    justifyContent: 'center',
  },
  valueText: { fontSize: 14, color: colors.text },
  placeholderText: { fontSize: 14, color: '#BBBBBB' },
});
