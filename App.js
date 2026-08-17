import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DataProvider, useData } from './src/data/DataContext';
import { setupAlertPatch, GlobalAlertHost } from './src/utils/globalAlert';
import { AICallLogFAB } from './src/components/AICallLog';
import { FloatingAICall } from './src/components/FloatingAICall';
import { colors } from './src/theme';

// Web 端 Alert.alert 是空实现，这里用自绘弹窗接管，保证提示/确认有反馈
setupAlertPatch();

// 全局错误边界：任何页面渲染出错时显示可读错误信息，而不是整页白屏
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#fff' }}>
          <Ionicons name="alert-circle-outline" size={42} color={colors.danger} />
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 14 }}>页面出现了一个错误</Text>
          <Text style={{ fontSize: 13, color: colors.textSecondary, marginTop: 10, textAlign: 'center', lineHeight: 20 }}>
            {String((this.state.error && this.state.error.message) || this.state.error)}
          </Text>
          <TouchableOpacity
            onPress={() => this.setState({ error: null })}
            style={{ marginTop: 22, paddingHorizontal: 28, paddingVertical: 12, backgroundColor: colors.primary, borderRadius: 12 }}
            activeOpacity={0.85}
          >
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>尝试恢复</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const TAB_ICONS = {
  Dashboard: { active: 'grid', inactive: 'grid-outline' },
  Rebate: { active: 'cash', inactive: 'cash-outline' },
  Underwater: { active: 'water', inactive: 'water-outline' },
  Schedule: { active: 'calendar', inactive: 'calendar-outline' },
  More: { active: 'ellipsis-horizontal-circle', inactive: 'ellipsis-horizontal-circle-outline' },
};

import DashboardScreen from './src/screens/DashboardScreen';
import RebateScreen from './src/screens/RebateScreen';
import UnderwaterScreen from './src/screens/UnderwaterScreen';
import CasesScreen from './src/screens/CasesScreen';
import ScheduleScreen from './src/screens/ScheduleScreen';
import BlacklistScreen from './src/screens/BlacklistScreen';
import WritingScreen from './src/screens/WritingScreen';
import StyleTrainScreen from './src/screens/StyleTrainScreen';
import LibraryScreen from './src/screens/LibraryScreen';
import AIHubScreen from './src/screens/AIHubScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import AccountsScreen from './src/screens/AccountsScreen';
import MoreScreen from './src/screens/MoreScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const headerStyle = {
  headerStyle: { backgroundColor: colors.card },
  headerTintColor: colors.text,
  headerTitleStyle: { fontWeight: '700', fontSize: 17 },
  headerShadowVisible: false,
  headerBackTitleVisible: false,
};

function MainTabs() {
  const { db } = useData();
  const accountName = db.accountNames[db.currentAccount];

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          const ic = TAB_ICONS[route.name];
          return <Ionicons name={focused ? ic.active : ic.inactive} size={size} color={color} />;
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        headerStyle,
        headerShadowVisible: false,
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: `总览 · ${accountName}` }} />
      <Tab.Screen name="Rebate" component={RebateScreen} options={{ title: '平台返点' }} />
      <Tab.Screen name="Underwater" component={UnderwaterScreen} options={{ title: '水下合作' }} />
      <Tab.Screen name="Schedule" component={ScheduleScreen} options={{ title: '档期与 DDL' }} />
      <Tab.Screen name="More" component={MoreScreen} options={{ title: '更多' }} />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  return (
    <Stack.Navigator screenOptions={headerStyle}>
      <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
      <Stack.Screen name="Cases" component={CasesScreen} options={{ title: '合作案例库' }} />
      <Stack.Screen name="Blacklist" component={BlacklistScreen} options={{ title: '避雷品牌' }} />
      <Stack.Screen name="Writing" component={WritingScreen} options={{ title: '写作助手' }} />
      <Stack.Screen name="StyleTrain" component={StyleTrainScreen} options={{ title: '风格训练' }} />
      <Stack.Screen name="Library" component={LibraryScreen} options={{ title: '词库管理' }} />
      <Stack.Screen name="AIHub" component={AIHubScreen} options={{ title: 'AI 中心' }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: '设置' }} />
      <Stack.Screen name="Accounts" component={AccountsScreen} options={{ title: '账号管理' }} />
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <DataProvider>
          <NavigationContainer>
            <AppNavigator />
          </NavigationContainer>
          <GlobalAlertHost />
          <AICallLogFAB />
          <FloatingAICall />
          <StatusBar style="dark" />
        </DataProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
