import { requireOptionalNativeModule, EventEmitter } from 'expo-modules-core';

interface Native {
  isReady(): boolean;
  prepare(): Promise<boolean>;
  start(configJson: string, dnsttJson: string | null, sshwsJson?: string | null): Promise<void>;
  stop(): Promise<void>;
  takeCrashReport?(): string;
}

/** Module natif Android (absent sur web/iOS et tant que le projet natif n'est pas généré). */
export const VpnBridge = requireOptionalNativeModule<Native>('VpnBridge');
export const vpnBridgeEvents: { addListener(name: string, cb: (e: any) => void): unknown } | null = VpnBridge ? (new EventEmitter(VpnBridge as any) as any) : null;
export const nativeEngineReady = (): boolean => { try { return !!VpnBridge && VpnBridge.isReady(); } catch { return false; } };

/** Trace du dernier plantage du moteur (lue une seule fois), ou '' ; absent dans les anciens APK. */
export const takeCrashReport = (): string => { try { return VpnBridge?.takeCrashReport?.() ?? ''; } catch { return ''; } };
