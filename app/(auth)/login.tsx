
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Image, KeyboardAvoidingView, Platform, Alert, ActivityIndicator } from 'react-native';
import { supabase } from '../../services/supabase';
import { StatusBar } from 'expo-status-bar';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Gabim', 'Ju lutem mbushni të gjitha fushat.');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: password,
    });

    if (error) {
      Alert.alert('Dështoi', 'Kredencialet janë të pasakta ose llogaria nuk ekziston.');
    }
    setLoading(false);
  };

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <StatusBar style="dark" />
      <View style={styles.inner}>
        <View style={styles.logoContainer}>
          <Text style={styles.kedsText}>KEDS</Text>
          <Text style={styles.mobileText}>MOBILE</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Email Zyrtar</Text>
          <TextInput
            style={styles.input}
            placeholder="email@keds-energy.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <Text style={styles.label}>Fjalëkalimi</Text>
          <TextInput
            style={styles.input}
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity 
            style={[styles.button, loading && styles.buttonDisabled]} 
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>KYÇUNI NË SISTEM</Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.footerText}>Versioni 1.0.0 (Individual)</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  inner: { flex: 1, padding: 30, justifyContent: 'center' },
  logoContainer: { alignItems: 'center', marginBottom: 50 },
  kedsText: { fontSize: 48, fontWeight: '900', color: '#003399', letterSpacing: -2 },
  mobileText: { fontSize: 14, fontWeight: 'bold', color: '#EE3124', letterSpacing: 4, marginTop: -10 },
  form: { width: '100%' },
  label: { fontSize: 10, fontWeight: 'bold', color: '#9ca3af', marginBottom: 5, textTransform: 'uppercase' },
  input: { backgroundColor: '#fff', padding: 15, borderRadius: 0, marginBottom: 20, borderWidth: 1, borderColor: '#e5e7eb', fontSize: 16, fontWeight: '600' },
  button: { backgroundColor: '#003399', padding: 18, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 5 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 12, letterSpacing: 1 },
  footerText: { textAlign: 'center', marginTop: 40, fontSize: 10, color: '#d1d5db', fontWeight: 'bold', textTransform: 'uppercase' }
});
