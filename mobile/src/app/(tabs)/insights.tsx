import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';
import {
  fetchDailySummary,
  fetchReminderSuggestions,
  fetchWeeklyAnalysis,
  sendHabitChat,
  type AiTextResponse,
} from '@/services/api';
import {
  buildDailyAiStats,
  buildWeeklyAiStats,
  extractRecentSkipReasons,
} from '@/utils/aiStats';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

type InsightAction = 'daily' | 'weekly' | 'suggestions' | 'chat' | null;

export default function InsightsScreen() {
  const theme = useTheme();
  const { checkIns, events, settings } = useHydration();

  const [busyAction, setBusyAction] = useState<InsightAction>(null);
  const [insightResult, setInsightResult] = useState<{
    title: string;
    data: AiTextResponse;
  } | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);

  const runInsight = async (action: 'daily' | 'weekly' | 'suggestions') => {
    setBusyAction(action);
    setErrorText(null);
    const now = new Date();

    const result =
      action === 'daily'
        ? await fetchDailySummary(buildDailyAiStats(checkIns, events, settings, now))
        : action === 'weekly'
          ? await fetchWeeklyAnalysis(buildWeeklyAiStats(checkIns, events, settings, now))
          : await fetchReminderSuggestions({
              ...buildDailyAiStats(checkIns, events, settings, now),
              recentSkipReasons: extractRecentSkipReasons(events),
            });

    setBusyAction(null);

    if (!result.ok) {
      setErrorText(result.error);
      return;
    }

    const title =
      action === 'daily'
        ? 'Daily Habit Summary'
        : action === 'weekly'
          ? 'Weekly Consistency Analysis'
          : 'Reminder Suggestions';

    setInsightResult({ title, data: result.data });
  };

  const handleSendChat = async () => {
    const trimmed = chatInput.trim();
    if (!trimmed || busyAction !== null) {
      return;
    }

    setChatInput('');
    setErrorText(null);
    setBusyAction('chat');

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setChatHistory((prev) => [...prev, userTurn]);

    const result = await sendHabitChat(trimmed, buildDailyAiStats(checkIns, events, settings));
    setBusyAction(null);

    if (!result.ok) {
      setErrorText(result.error);
      return;
    }

    const assistantTurn: ChatTurn = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      text: result.data.text,
      meta: result.data.provider === 'gemini' ? result.data.model : 'Local coaching fallback',
    };
    setChatHistory((prev) => [...prev, assistantTurn]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>Insights</Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
              Optional Gemini habit coaching via your backend
            </Text>
          </View>

          <Card style={[styles.disclaimerCard, { backgroundColor: theme.accentSoft, borderColor: 'transparent' }]}>
            <Text style={[styles.disclaimerTitle, { color: theme.accentText }]}>
              Habit Coaching Only · Private
            </Text>
            <Text style={[styles.disclaimerText, { color: theme.textSecondary }]}>
              No medical diagnoses or prescribed water amounts. Only anonymized check-in counts and
              schedule settings are sent — never your email, photos, or device IDs.
            </Text>
          </Card>

          {/* Quick Insight Buttons */}
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Quick Habit Reports</Text>
            <View style={styles.actionCol}>
              <Pressable
                disabled={busyAction !== null}
                onPress={() => runInsight('daily')}
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: pressed ? theme.accentPressed : theme.accent },
                ]}>
                {busyAction === 'daily' ? (
                  <ActivityIndicator size="small" color={theme.onAccent} />
                ) : (
                  <Text style={[styles.actionBtnText, { color: theme.onAccent }]}>
                    Daily Habit Summary
                  </Text>
                )}
              </Pressable>

              <View style={styles.actionRow}>
                <Pressable
                  disabled={busyAction !== null}
                  onPress={() => runInsight('weekly')}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: pressed ? theme.backgroundSelected : theme.background,
                      borderColor: theme.border,
                    },
                  ]}>
                  {busyAction === 'weekly' ? (
                    <ActivityIndicator size="small" color={theme.accent} />
                  ) : (
                    <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
                      Weekly Analysis
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  disabled={busyAction !== null}
                  onPress={() => runInsight('suggestions')}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: pressed ? theme.backgroundSelected : theme.background,
                      borderColor: theme.border,
                    },
                  ]}>
                  {busyAction === 'suggestions' ? (
                    <ActivityIndicator size="small" color={theme.accent} />
                  ) : (
                    <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
                      Suggestions
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          </Card>

          {errorText && (
            <Card style={[styles.errorCard, { backgroundColor: theme.dangerSoft, borderColor: 'transparent' }]}>
              <Text style={[styles.errorText, { color: theme.danger }]}>{errorText}</Text>
            </Card>
          )}

          {insightResult && (
            <Card style={styles.card}>
              <View style={styles.resultHeader}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {insightResult.title}
                </Text>
                <View style={[styles.providerBadge, { backgroundColor: theme.accentSoft }]}>
                  <Text style={[styles.providerText, { color: theme.accentText }]}>
                    {insightResult.data.provider === 'gemini'
                      ? insightResult.data.model
                      : 'Local Fallback'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.resultBody, { color: theme.text }]}>
                {insightResult.data.text}
              </Text>
              <Text style={[styles.tinyNote, { color: theme.textMuted }]}>
                {insightResult.data.disclaimer}
              </Text>
            </Card>
          )}

          {/* Habit Assistant Chat */}
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Habit Assistant</Text>
            <Text style={[styles.helper, { color: theme.textMuted }]}>
              Ask about reminder timing, snooze friction, or keeping a consistent routine.
            </Text>

            {chatHistory.length > 0 && (
              <View style={styles.chatList}>
                {chatHistory.map((turn) => {
                  const isUser = turn.role === 'user';
                  return (
                    <View
                      key={turn.id}
                      style={[
                        styles.bubble,
                        isUser
                          ? { alignSelf: 'flex-end', backgroundColor: theme.accent }
                          : { alignSelf: 'flex-start', backgroundColor: theme.background },
                      ]}>
                      <Text
                        style={[
                          styles.bubbleText,
                          { color: isUser ? theme.onAccent : theme.text },
                        ]}>
                        {turn.text}
                      </Text>
                      {turn.meta && (
                        <Text style={[styles.bubbleMeta, { color: theme.textMuted }]}>
                          {turn.meta}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            <View style={styles.inputRow}>
              <TextInput
                value={chatInput}
                onChangeText={setChatInput}
                placeholder="e.g., How do I cut afternoon snoozes?"
                placeholderTextColor={theme.textMuted}
                maxLength={400}
                style={[
                  styles.input,
                  { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                ]}
              />
              <Pressable
                disabled={busyAction !== null || !chatInput.trim()}
                onPress={handleSendChat}
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor: chatInput.trim() ? theme.accent : theme.backgroundSelected,
                  },
                ]}>
                {busyAction === 'chat' ? (
                  <ActivityIndicator size="small" color={theme.onAccent} />
                ) : (
                  <Text
                    style={[
                      styles.sendBtnText,
                      { color: chatInput.trim() ? theme.onAccent : theme.textMuted },
                    ]}>
                    Ask
                  </Text>
                )}
              </Pressable>
            </View>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.three,
    paddingBottom: Spacing.five,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  header: {
    paddingVertical: Spacing.one,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  disclaimerCard: {
    gap: 4,
  },
  disclaimerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  disclaimerText: {
    fontSize: 12,
    lineHeight: 18,
  },
  card: {
    gap: Spacing.two + 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  helper: {
    fontSize: 12,
    lineHeight: 17,
  },
  actionCol: {
    gap: Spacing.two + 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two + 2,
  },
  actionBtn: {
    paddingVertical: 13,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errorCard: {
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  providerBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  providerText: {
    fontSize: 11,
    fontWeight: '700',
  },
  resultBody: {
    fontSize: 14,
    lineHeight: 21,
  },
  tinyNote: {
    fontSize: 11,
    lineHeight: 16,
  },
  chatList: {
    gap: Spacing.two,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 4,
  },
  bubbleText: {
    fontSize: 13,
    lineHeight: 19,
  },
  bubbleMeta: {
    fontSize: 10,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  sendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
