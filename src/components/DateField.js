// 跨平台日期选择器
// Web：用 createElement 直接渲染原生 <input type="date">（react-native-web 的 TextInput 不支持 type 属性）
// Android/iOS：点击弹出系统日期选择器（@react-native-community/datetimepicker）
import React, { useState } from 'react';
import { Platform, View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors } from '../theme';

function WebDateField({ value, onChange, placeholder }) {
  // react-native-web 的 TextInput 会忽略 type="date"，
  // 必须用 createElement 直接创建 <input type="date"> 才有日期选择器
  const inputRef = React.useRef(null);
  return (
    <View style={styles.webWrapper}>
      {React.createElement('input', {
        ref: inputRef,
        type: 'date',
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

function NativeDateField({ value, onChange, placeholder }) {
  const [show, setShow] = useState(false);
  const DateTimePicker = require('@react-native-community/datetimepicker').default;

  const current = value ? new Date(value + 'T00:00:00') : new Date();
  const fmt = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return (
    <View>
      <TouchableOpacity style={styles.input} onPress={() => setShow(true)}>
        <Text style={value ? styles.valueText : styles.placeholderText}>{value || placeholder}</Text>
      </TouchableOpacity>
      {show && (
        <DateTimePicker
          value={current}
          mode="date"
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

export default function DateField(props) {
  return Platform.OS === 'web' ? <WebDateField {...props} /> : <NativeDateField {...props} />;
}

const styles = StyleSheet.create({
  webWrapper: {
    // 确保 wrapper 不影响布局
  },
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
