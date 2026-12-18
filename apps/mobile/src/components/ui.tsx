import * as React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { cn } from './cn';

export const Screen = ({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  padded = false,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
}) => (
  <SafeAreaView style={{ flex: 1, backgroundColor: '#07070a' }} edges={['top']}>
    {scroll ? (
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        className={cn('flex-1', padded && 'px-4')}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#f97316" />
          ) : undefined
        }
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    ) : (
      <View className="flex-1">{children}</View>
    )}
  </SafeAreaView>
);

export const AppText = ({
  children,
  className,
  numberOfLines,
  onPress,
}: {
  children: React.ReactNode;
  className?: string;
  numberOfLines?: number;
  onPress?: () => void;
}) => (
  <Text
    className={cn('text-[15px] text-foreground', className)}
    numberOfLines={numberOfLines}
    onPress={onPress}
  >
    {children}
  </Text>
);

export const Button = ({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  className,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  className?: string;
}) => {
  const variants = {
    primary: 'bg-primary',
    secondary: 'bg-elevated',
    outline: 'border border-border bg-transparent',
    ghost: 'bg-transparent',
    danger: 'bg-live',
  };
  const textVariants = {
    primary: 'text-black',
    secondary: 'text-foreground',
    outline: 'text-foreground',
    ghost: 'text-foreground',
    danger: 'text-white',
  };
  const sizes = {
    sm: 'px-3 py-1.5',
    md: 'px-4 py-2.5',
    lg: 'px-5 py-3.5',
  };
  const textSizes = { sm: 'text-xs', md: 'text-sm', lg: 'text-base' };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={cn(
        'flex-row items-center justify-center gap-2 rounded-full',
        variants[variant],
        sizes[size],
        (disabled || loading) && 'opacity-50',
        className,
      )}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#000' : '#f6f5f3'} size="small" />
      ) : icon ? (
        <Ionicons
          name={icon}
          size={16}
          color={variant === 'primary' ? '#000' : '#f6f5f3'}
        />
      ) : null}
      <Text className={cn('font-bold', textVariants[variant], textSizes[size])}>{label}</Text>
    </Pressable>
  );
};

export const IconButton = ({
  name,
  onPress,
  size = 20,
  color = '#9b9aa3',
  className,
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  size?: number;
  color?: string;
  className?: string;
}) => (
  <Pressable onPress={onPress} className={cn('rounded-full p-2 active:bg-elevated', className)}>
    <Ionicons name={name} size={size} color={color} />
  </Pressable>
);

export const Card = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <View className={cn('rounded-2xl border border-border bg-surface p-4', className)}>{children}</View>
);

export const Avatar = ({
  uri,
  name,
  size = 40,
  ring = false,
}: {
  uri?: string | null;
  name: string;
  size?: number;
  ring?: boolean;
}) => {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className={cn(
        'items-center justify-center overflow-hidden bg-elevated',
        ring && 'border-2 border-primary',
      )}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} />
      ) : (
        <Text className="font-bold text-foreground" style={{ fontSize: size * 0.36 }}>
          {initials}
        </Text>
      )}
    </View>
  );
};

export const Badge = ({
  label,
  tone = 'default',
}: {
  label: string;
  tone?: 'default' | 'live' | 'premium' | 'success';
}) => {
  const tones = {
    default: 'bg-elevated',
    live: 'bg-live',
    premium: 'bg-amber-500',
    success: 'bg-emerald-500/20',
  };
  return (
    <View className={cn('rounded-full px-2 py-0.5', tones[tone])}>
      <Text className="text-[10px] font-bold uppercase text-white">{label}</Text>
    </View>
  );
};

export const Input = ({ className, ...props }: TextInputProps) => (
  <TextInput
    placeholderTextColor="#6f6e78"
    className={cn(
      'rounded-xl border border-border bg-elevated px-3.5 py-3 text-[15px] text-foreground',
      className,
    )}
    {...props}
  />
);

export const Spinner = ({ label }: { label?: string }) => (
  <View className="items-center justify-center gap-2 py-10">
    <ActivityIndicator color="#f97316" />
    {label ? <Text className="text-xs text-muted">{label}</Text> : null}
  </View>
);

export const Empty = ({
  icon = 'sparkles-outline',
  title,
  description,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description?: string;
}) => (
  <View className="items-center gap-2 px-6 py-12">
    <Ionicons name={icon} size={28} color="#9b9aa3" />
    <Text className="text-base font-bold text-foreground">{title}</Text>
    {description ? (
      <Text className="text-center text-xs leading-5 text-muted">{description}</Text>
    ) : null}
  </View>
);

export const SectionTitle = ({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) => (
  <View className="mb-3 flex-row items-center justify-between">
    <Text className="text-base font-extrabold text-foreground">{title}</Text>
    {action}
  </View>
);

export const formatRupiah = (value: string | number | bigint) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value));

export const compact = (value: number) => {
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}K`;
  return `${(value / 1_000_000).toFixed(1)}M`;
};

export const timeAgo = (iso: string) => {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds} dtk`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} mnt`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hr`;
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
};
