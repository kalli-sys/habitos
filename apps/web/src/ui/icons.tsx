import {
  Apple, Bed, Bike, BookOpen, Brain, Brush, Check, CigaretteOff, Droplet, Dumbbell, Flower2, Footprints, Heart, House, Languages, Leaf,
  Music, NotebookPen, PenLine, Repeat2, Smartphone, Sparkles, Sun, Target, type LucideIcon,
} from 'lucide-react';
import { isEmoji, type TabId } from '@habitos/core';

export const habitIcons: Record<string, { icon: LucideIcon; label: string }> = {
  check: { icon: Check, label: 'Marca' }, book: { icon: BookOpen, label: 'Libro' }, flower: { icon: Flower2, label: 'Flor' },
  dumbbell: { icon: Dumbbell, label: 'Pesa' }, pen: { icon: PenLine, label: 'Pluma' }, droplet: { icon: Droplet, label: 'Agua' },
  languages: { icon: Languages, label: 'Idiomas' }, bed: { icon: Bed, label: 'Cama' }, footprints: { icon: Footprints, label: 'Pasos' },
  bike: { icon: Bike, label: 'Bicicleta' }, apple: { icon: Apple, label: 'Manzana' }, brain: { icon: Brain, label: 'Mente' },
  heart: { icon: Heart, label: 'Corazón' }, sun: { icon: Sun, label: 'Sol' }, leaf: { icon: Leaf, label: 'Hoja' },
  music: { icon: Music, label: 'Música' }, brush: { icon: Brush, label: 'Pincel' }, phone: { icon: Smartphone, label: 'Teléfono' },
  nosmoke: { icon: CigaretteOff, label: 'Sin tabaco' }, sparkles: { icon: Sparkles, label: 'Brillo' },
};
export const HabitIcon = ({ name, size = 20 }: { name: string; size?: number }) => {
  if (!habitIcons[name] && isEmoji(name)) return <span className="emo" style={{ width: size, height: size, fontSize: size * 1.05 }} aria-hidden>{name}</span>;
  const I = (habitIcons[name] ?? habitIcons.check!).icon;
  return <I size={size} strokeWidth={1.9} aria-hidden />;
};
export const tabIcons: Record<TabId, LucideIcon> = { inicio: House, habitos: Repeat2, metas: Target, bienestar: Heart, diario: NotebookPen };
