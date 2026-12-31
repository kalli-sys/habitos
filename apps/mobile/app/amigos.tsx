import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Friends, FriendView, useFriends } from '../src/Friends';
import { RaceForm, RaceView } from '../src/Races';
import { useUi } from '../src/ui';

export default function Screen() {
  const { c } = useUi(), router = useRouter(), { race: first, goal } = useLocalSearchParams<{ race?: string; goal?: string }>(), direct = (first !== undefined || goal !== undefined) && router.canGoBack(), { friends, status } = useFriends(), box = useRef<ComponentRef<typeof ScrollView>>(null);
  const [at, go] = useState<{ friend?: string; race?: string; dare?: string }>({ race: first, dare: goal === undefined ? undefined : '' }), f = friends.find((x) => x.id === at.friend), r = status.circle?.races.find((x) => x.id === at.race);
  useEffect(() => { box.current?.scrollTo({ y: 0, animated: false }); }, [at]);
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80} style={{ flex: 1, backgroundColor: c.bg }}><ScrollView ref={box} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 60, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
    {r ? <RaceView key={r.id} r={r} back={() => (direct ? router.back() : go({}))} /> : at.dare !== undefined ? <RaceForm to={at.dare} goal={goal} back={() => (direct ? router.back() : go(at.dare ? { friend: at.dare } : {}))} onDone={(id) => go({ race: id })} />
      : f ? <FriendView key={f.id} f={f} back={() => go({})} onDare={() => go({ dare: f.id })} onWrite={() => router.replace({ pathname: '/carta', params: { to: f.id } })} /> : <Friends onPick={(id) => go({ friend: id })} onRace={(id) => go({ race: id })} onNew={() => go({ dare: '' })} />}</ScrollView></KeyboardAvoidingView>;
}
