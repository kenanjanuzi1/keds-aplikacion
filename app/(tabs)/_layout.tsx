
import { Tabs } from 'expo-router';
import { Home, Users, ClipboardList, History, PlusCircle } from 'lucide-react-native';

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: '#003399',
      tabBarInactiveTintColor: '#9ca3af',
      tabBarStyle: { height: 60, paddingBottom: 10, paddingTop: 5 },
      tabBarLabelStyle: { fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
      headerStyle: { backgroundColor: '#fff' },
      headerTitleStyle: { fontWeight: '900', fontSize: 18, color: '#003399', textTransform: 'uppercase' },
    }}>
      <Tabs.Screen 
        name="index" 
        options={{ 
          title: 'Dashboard',
          tabBarIcon: ({ color }) => <Home size={24} color={color} />,
        }} 
      />
      <Tabs.Screen 
        name="consumers" 
        options={{ 
          title: 'Lista',
          tabBarIcon: ({ color }) => <Users size={24} color={color} />,
        }} 
      />
      <Tabs.Screen 
        name="activities" 
        options={{ 
          title: 'Regjistro',
          tabBarIcon: ({ color }) => <PlusCircle size={28} color={color} />,
        }} 
      />
      <Tabs.Screen 
        name="history" 
        options={{ 
          title: 'Historiku',
          tabBarIcon: ({ color }) => <History size={24} color={color} />,
        }} 
      />
    </Tabs>
  );
}
