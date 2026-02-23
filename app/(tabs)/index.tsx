
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, RefreshControl } from 'react-native';
import { supabase } from '../../services/supabase';
import { Zap, AlertTriangle, Users, FileText } from 'lucide-react-native';

export default function Dashboard() {
  const [stats, setStats] = useState({ consumers: 0, activities: 0, pending: 0 });
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = async () => {
    // Në një implementim real, këtu do të bënim count() në Supabase
    // Për këtë demo, vendosim vlera fikse ose thirrje të thjeshta
    setStats({ consumers: 12540, activities: 45, pending: 12 });
  };

  useEffect(() => { fetchStats(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchStats();
    setRefreshing(false);
  };

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text style={styles.welcome}>Mirëseerdhët,</Text>
        <Text style={styles.user}>PUNËTOR I TERRENIT</Text>
      </View>

      <View style={styles.statsGrid}>
        <StatCard title="Konsumatorë" value={stats.consumers.toLocaleString()} icon={<Users size={20} color="#003399" />} />
        <StatCard title="Aktivitete Sot" value={stats.activities.toString()} icon={<Zap size={20} color="#059669" />} />
        <StatCard title="Ankesa në Pritje" value={stats.pending.toString()} icon={<AlertTriangle size={20} color="#dc2626" />} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Veprimet e Shpejta</Text>
        <TouchableOpacity style={styles.actionButton}>
          <Zap size={24} color="#fff" />
          <Text style={styles.actionText}>SHKYQJE E RE</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#059669' }]}>
          <FileText size={24} color="#fff" />
          <Text style={styles.actionText}>REGJISTRO INKASIMIN</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function StatCard({ title, value, icon }: any) {
  return (
    <View style={styles.card}>
      {icon}
      <Text style={styles.cardValue}>{value}</Text>
      <Text style={styles.cardTitle}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  header: { padding: 25, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  welcome: { fontSize: 14, color: '#9ca3af', fontWeight: 'bold' },
  user: { fontSize: 24, fontWeight: '900', color: '#111827' },
  statsGrid: { padding: 15, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { backgroundColor: '#fff', width: '48%', padding: 20, marginBottom: 15, borderLeftWidth: 4, borderLeftColor: '#003399', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  cardValue: { fontSize: 22, fontWeight: '900', color: '#111827', marginTop: 10 },
  cardTitle: { fontSize: 9, fontWeight: 'bold', color: '#9ca3af', textTransform: 'uppercase', marginTop: 2 },
  section: { padding: 25 },
  sectionTitle: { fontSize: 12, fontWeight: '900', color: '#374151', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 15 },
  actionButton: { backgroundColor: '#003399', padding: 20, borderRadius: 0, flexDirection: 'row', alignItems: 'center', gap: 15, marginBottom: 12 },
  actionText: { color: '#fff', fontWeight: 'bold', fontSize: 14, letterSpacing: 1 }
});
