import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Friends, FriendView, useFriends } from '../src/Friends';
import { useUi } from '../src/ui';

export default function Screen() {
  const { c } = useUi(), router = useRouter(), { friends } = useFriends(), [id, setId] = useState(''), f = friends.find((x) => x.id === id), box = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { box.current?.scrollTo({ y: 0, animated: false }); }, [id]);
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80} style={{ flex: 1, backgroundColor: c.bg }}><ScrollView ref={box} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 60, width: '100%', maxWidth: 620, alignSelf: 'center' }}>{f ? <FriendView key={f.id} f={f} back={() => setId('')} onWrite={() => router.replace({ pathname: '/carta', params: { to: f.id } })} /> : <Friends onPick={setId} />}</ScrollView></KeyboardAvoidingView>;
}
