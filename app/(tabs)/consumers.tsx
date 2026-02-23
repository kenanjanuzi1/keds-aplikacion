
import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, TextInput, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { supabase } from '../../services/supabase';
import { Search, MapPin } from 'lucide-react-native';

export default function ConsumerList() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 20;

  const fetchData = async (reset = false) => {
    setLoading(true);
    const from = reset ? 0 : page * pageSize;
    const to = from + pageSize - 1;

    let q = supabase
      .from('consumers')
      .select('*')
      .range(from, to)
      .order('dmi', { ascending: true });

    if (query) {
      q = q.or(`dmi.ilike.%${query}%,emri.ilike.%${query}%,nr_njehsorit.ilike.%${query}%`);
    }

    const { data: results, error } = await q;

    if (!error && results) {
      setData(reset ? results : [...data, ...results]);
      if (!reset) setPage(page + 1);
    }
    setLoading(false);
  };

  useEffect(() => { 
    const timer = setTimeout(() => fetchData(true), 500);
    return () => clearTimeout(timer);
  }, [query]);

  const renderItem = ({ item }: any) => (
    <TouchableOpacity style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.dmi}>DMI: {item.dmi}</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>{item.statusi || 'AKTIV'}</Text></View>
      </View>
      <Text style={styles.name}>{item.emri || 'I PANJOHUR'}</Text>
      <View style={styles.infoRow}>
        <MapPin size={12} color="#9ca3af" />
        <Text style={styles.address}>{item.adresa || 'Pa adresë'}</Text>
      </View>
      <View style={styles.footer}>
        <View>
          <Text style={styles.footerLabel}>Njehsori</Text>
          <Text style={styles.footerVal}>{item.nr_njehsorit || '—'}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.footerLabel}>Borxhi</Text>
          <Text style={styles.debt}>€{item.fatura_fundit || '0.00'}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.searchContainer}>
        <Search size={20} color="#9ca3af" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Kërko me DMI, Emër ose Njehsor..."
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <FlatList
        data={data}
        renderItem={renderItem}
        keyExtractor={item => item.dmi}
        contentContainerStyle={{ padding: 15 }}
        onEndReached={() => fetchData()}
        onEndReachedThreshold={0.5}
        ListFooterComponent={loading ? <ActivityIndicator color="#003399" style={{ margin: 20 }} /> : null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  searchContainer: { backgroundColor: '#fff', padding: 15, borderBottomWidth: 1, borderBottomColor: '#e5e7eb', flexDirection: 'row', alignItems: 'center' },
  searchIcon: { marginRight: 10 },
  searchInput: { flex: 1, fontSize: 16, fontWeight: '500' },
  card: { backgroundColor: '#fff', padding: 20, marginBottom: 12, borderLeftWidth: 5, borderLeftColor: '#003399', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 1 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  dmi: { fontSize: 12, fontWeight: 'bold', color: '#003399' },
  badge: { backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontSize: 9, fontWeight: '900', color: '#003399', textTransform: 'uppercase' },
  name: { fontSize: 18, fontWeight: '900', color: '#111827', textTransform: 'uppercase', marginBottom: 5 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 15 },
  address: { fontSize: 12, color: '#6b7280', fontWeight: '500' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 15 },
  footerLabel: { fontSize: 9, fontWeight: 'bold', color: '#9ca3af', textTransform: 'uppercase' },
  footerVal: { fontSize: 14, fontWeight: 'bold', color: '#374151' },
  debt: { fontSize: 16, fontWeight: '900', color: '#dc2626' }
});
